# The decoder

`decode.wasm` and `decode.js` read sound and video files that browsers can't, or that they read differently from one another. They are FFmpeg 9.0.2, unchanged, with only its sound decoders and file readers switched on, and the small file `dec.c` in front.

To build them again, with Emscripten installed, get the source from https://ffmpeg.org/releases/ffmpeg-9.0.2.tar.xz and run inside it:

```
./configure --cc=emcc --cxx=em++ --ar=emar --ranlib=emranlib --nm=emnm --enable-cross-compile --target-os=none --arch=wasm32 --disable-everything --disable-autodetect --disable-asm --disable-inline-asm --disable-pthreads --disable-programs --disable-doc --disable-debug --disable-network --disable-avdevice --disable-avfilter --disable-swscale --enable-swresample --enable-small --extra-cflags='-O3 -msimd128' --enable-decoder='aac,aac_latm,mp1float,mp2float,mp3float,mp3adufloat,mp3on4float,ac3,eac3,dca,truehd,mlp,flac,alac,als,ape,wavpack,tta,tak,wmav1,wmav2,wmapro,wmalossless,wmavoice,vorbis,opus,speex,amrnb,amrwb,mpc7,mpc8,shorten,cook,ra_144,ra_288,sipr,atrac1,atrac3,atrac3al,atrac3p,atrac3pal,qdm2,qdmc,mace3,mace6,gsm,gsm_ms,nellymoser,qcelp,evrc,ilbc,imc,truespeech,on2avc,twinvq,metasound,dsd_lsbf,dsd_msbf,dsd_lsbf_planar,dsd_msbf_planar,dvaudio,sbc,qoa,adpcm_ms,adpcm_ima_wav,adpcm_ima_qt,adpcm_yamaha,adpcm_swf,adpcm_g722,adpcm_g726,adpcm_g726le,g729,g723_1,pcm_*,s302m' --enable-demuxer='aac,ac3,eac3,aiff,amr,amrnb,amrwb,ape,asf,au,avi,caf,dsf,dts,dtshd,dv,flac,flv,gsm,iff,latm,loas,m4v,matroska,mov,mp3,mpc,mpc8,mpegps,mpegts,mxf,nut,ogg,oma,qoa,rm,sbc,shorten,sln,sox,swf,tak,truehd,mlp,tta,vqf,voc,w64,wav,wv,wtv,mmf,nistsphere,xwma,iamf' --enable-parser='aac,aac_latm,ac3,dca,flac,mpegaudio,opus,vorbis,mlp,sbc,cook,gsm,tak,amr,xma,dolby_e,ftr'
make -j8
```

Then, from this folder, with `F` as the path to that source:

```
emcc -O3 -msimd128 -I$F dec.c $F/libavformat/libavformat.a $F/libavcodec/libavcodec.a $F/libswresample/libswresample.a $F/libavutil/libavutil.a -o decode.mjs -sMODULARIZE -sEXPORT_ES6 -sENVIRONMENT=worker -sALLOW_MEMORY_GROWTH -sINITIAL_MEMORY=33554432 -sSTACK_SIZE=1048576 -sEXPORTED_RUNTIME_METHODS=HEAPU8,HEAPF32,UTF8ToString -sFILESYSTEM=0 -sINCOMING_MODULE_JS_API=wasmBinary,locateFile --no-entry
```

and rename `decode.mjs` to `decode.js`.

FFmpeg is under the LGPL, version 2.1 or later. Nothing under the GPL is switched on. Its licence is in `public/split/licences.txt`.
