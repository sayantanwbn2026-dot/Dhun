/* Any sound or film file in, plain 44,100 Hz stereo out. Reads the file through JavaScript a piece at a time, so a long film never has to fit in memory. */
#include <emscripten.h>
#include <libavformat/avformat.h>
#include <libavcodec/avcodec.h>
#include <libswresample/swresample.h>
#include <libavutil/opt.h>
#include <libavutil/avstring.h>
EM_JS(int, js_read, (void *buf, double at, int n), { return Module.pull(buf, at, n); });
static AVFormatContext *fmt; static AVCodecContext *cc; static SwrContext *swr; static AVPacket *pkt; static AVFrame *fr; static int st = -1, ended, rate; static double pos, size, dur; static float *out; static int cap; static char tag[256];
static int rd(void *o, uint8_t *b, int n) { int r = js_read(b, pos, n); if (r <= 0) return AVERROR_EOF; pos += r; return r; }
static int64_t sk(void *o, int64_t at, int how) { if (how & AVSEEK_SIZE) return (int64_t)size; how &= ~AVSEEK_FORCE; if (how == SEEK_CUR) at += pos; else if (how == SEEK_END) at += size; if (at < 0) return -1; pos = at; return at; }
EMSCRIPTEN_KEEPALIVE void shut(void) { if (fmt) { AVIOContext *io = fmt->pb; avformat_close_input(&fmt); if (io) { av_freep(&io->buffer); avio_context_free(&io); } } avcodec_free_context(&cc); swr_free(&swr); av_packet_free(&pkt); av_frame_free(&fr); st = -1; ended = 0; }
/* 0 is ready. 1: not a file with sound or film in it. 2: a film or picture with no sound. 3: sound of a kind that can't be read. 4: locked. */
EMSCRIPTEN_KEEPALIVE int opens(double n) {
  shut(); size = n; pos = 0; av_log_set_level(AV_LOG_QUIET); unsigned char *b = av_malloc(65536); AVIOContext *io = avio_alloc_context(b, 65536, 0, 0, rd, 0, sk); fmt = avformat_alloc_context(); fmt->pb = io; fmt->flags |= AVFMT_FLAG_CUSTOM_IO;
  if (avformat_open_input(&fmt, "", 0, 0) < 0) { av_freep(&io->buffer); avio_context_free(&io); fmt = 0; return 1; }
  for (unsigned i = 0; i < fmt->nb_streams; i++) if (fmt->streams[i]->codecpar->codec_type != AVMEDIA_TYPE_AUDIO) fmt->streams[i]->discard = AVDISCARD_ALL;
  if (avformat_find_stream_info(fmt, 0) < 0 && !fmt->nb_streams) return 1;
  const AVCodec *c = 0; st = av_find_best_stream(fmt, AVMEDIA_TYPE_AUDIO, -1, -1, &c, 0);
  if (st == AVERROR_STREAM_NOT_FOUND) { st = -1; return 2; } if (st < 0 || !c) { int e = 3; for (unsigned i = 0; i < fmt->nb_streams; i++) if (fmt->streams[i]->codecpar->codec_tag == MKTAG('d','r','m','s') || fmt->streams[i]->codecpar->codec_tag == MKTAG('e','n','c','a')) e = 4; st = -1; return e; }
  for (unsigned i = 0; i < fmt->nb_streams; i++) if ((int)i != st) fmt->streams[i]->discard = AVDISCARD_ALL;
  cc = avcodec_alloc_context3(c); avcodec_parameters_to_context(cc, fmt->streams[st]->codecpar); cc->pkt_timebase = fmt->streams[st]->time_base; if (avcodec_open2(cc, c, 0) < 0) return 3;
  dur = fmt->streams[st]->duration > 0 ? fmt->streams[st]->duration * av_q2d(fmt->streams[st]->time_base) : fmt->duration > 0 ? fmt->duration / 1e6 : 0; pkt = av_packet_alloc(); fr = av_frame_alloc(); rate = 0;
  const char *k[] = { "title", "artist" }; tag[0] = 0; for (int i = 0; i < 2; i++) { AVDictionaryEntry *e = av_dict_get(fmt->metadata, k[i], 0, 0); av_strlcat(tag, e ? e->value : "", sizeof tag); if (!i) av_strlcat(tag, "\n", sizeof tag); }
  return 0;
}
EMSCRIPTEN_KEEPALIVE double lasts(void) { return dur; }
EMSCRIPTEN_KEEPALIVE const char *names(void) { return tag; }
EMSCRIPTEN_KEEPALIVE float *buf(void) { return out; }
static AVChannelLayout was;
/* The next piece: how many moments are at buf(), left and right after each other. 0 is the end. */
EMSCRIPTEN_KEEPALIVE int next(void) {
  for (;;) {
    int r = ended == 2 ? AVERROR_EOF : avcodec_receive_frame(cc, fr);
    if (r == AVERROR(EAGAIN)) {
      int p = av_read_frame(fmt, pkt); if (p < 0) { if (!ended) { ended = 1; avcodec_send_packet(cc, 0); } continue; }
      if (pkt->stream_index == st) avcodec_send_packet(cc, pkt); /* a damaged piece is skipped */ av_packet_unref(pkt); continue;
    }
    if (r < 0 && r != AVERROR_EOF) { if (ended) { ended = 2; } continue; }
    if (r == AVERROR_EOF) { ended = 2; if (!swr) return 0; if (cap < 16384) { out = av_realloc(out, 16384 * 8); cap = 16384; } uint8_t *o = (uint8_t *)out; int n = swr_convert(swr, &o, cap, 0, 0); return n > 0 ? n : 0; }
    if (!fr->nb_samples || fr->sample_rate <= 0) { av_frame_unref(fr); continue; }
    if (!swr || rate != fr->sample_rate || av_channel_layout_compare(&was, &fr->ch_layout)) {
      AVChannelLayout two = AV_CHANNEL_LAYOUT_STEREO, in = { 0 }; swr_free(&swr); if (fr->ch_layout.order == AV_CHANNEL_ORDER_UNSPEC) av_channel_layout_default(&in, fr->ch_layout.nb_channels); else av_channel_layout_copy(&in, &fr->ch_layout);
      if (swr_alloc_set_opts2(&swr, &two, AV_SAMPLE_FMT_FLT, 44100, &in, fr->format, fr->sample_rate, 0, 0) < 0) return 0; av_opt_set_int(swr, "filter_size", 64, 0); av_opt_set_double(swr, "cutoff", 0.97, 0);
      /* One voice in the middle keeps its level when it becomes two sides. */ if (in.nb_channels == 1) { double mx[2] = { 1, 1 }; swr_set_matrix(swr, mx, 1); } if (swr_init(swr) < 0) return 0; rate = fr->sample_rate; av_channel_layout_copy(&was, &fr->ch_layout); av_channel_layout_uninit(&in);
    }
    int want = swr_get_out_samples(swr, fr->nb_samples) + 32; if (want > cap) { out = av_realloc(out, want * 8); cap = want; } uint8_t *o = (uint8_t *)out; int n = swr_convert(swr, &o, cap, (const uint8_t **)fr->extended_data, fr->nb_samples); av_frame_unref(fr); if (n > 0) return n;
  }
}
