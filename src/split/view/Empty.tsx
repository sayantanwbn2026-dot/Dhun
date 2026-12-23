import { w } from "@/content/say";
import { SplitArt } from "@/side/art";
import { Btn, FileButton, usePhone } from "@/sideb/view/parts";
import { desk, useDesk } from "../desk";
import { mmss } from "./Waves";

export const FILES = "audio/*,video/*,.mp3,.wav,.flac,.m4a,.aac,.ogg,.opus,.wma,.aiff,.aif,.alac,.ape,.wv,.amr,.ac3,.dts,.mka,.caf,.mp4,.mov,.mkv,.webm,.avi,.wmv,.flv,.3gp,.m4v,.ts,.mpg,.mpeg";

export function Empty() {
  const s = useDesk(), phone = usePhone();
  if (s.stage === "reading") return <section className="sp-empty"><h2>{s.name}</h2><p role="status">{w("Opening your song")}</p><div className="sp-bar" data-go={s.share ? undefined : ""}><i style={{ transform: `scaleX(${s.share})` }} /></div></section>;
  return (
    <section className="sp-empty">
      <SplitArt />
      <h2>{w("Take any song apart")}</h2>
      <p>{w("Get the vocals, drums, bass, guitar and piano on their own. Mute any of them while the rest keeps playing.")}</p>
      {s.wrong && <p className="sp-wrong" role="alert">{s.wrong}</p>}
      {desk.able && <FileButton words={w("Choose a song")} pick={(f) => desk.open(f)} accept={FILES} className="btn sp-choose" />}
      <p className="sp-small">{phone ? w("MP3, WAV, FLAC, M4A, MP4, MOV and most others work. Your song stays on your device. Splitting needs a lot of memory, so use a computer if your phone closes the page.") : w("Or drop it anywhere here. MP3, WAV, FLAC, M4A, MP4, MOV and most others work. Your song stays on your device.")}</p>
      {s.kept.length > 0 && <div className="sp-kept"><h3>{w("Songs you split")}</h3><ul>{s.kept.map((c) => <li key={c.id}><button type="button" onClick={() => void desk.back(c.id)}><b>{c.name}</b><span>{[c.artist, mmss(c.frames / 44100)].filter(Boolean).join(", ")}</span></button><Btn icon="bin" label={w("Delete {name} from this browser", { name: c.name })} onClick={() => void desk.forget(c.id)} /></li>)}</ul></div>}
    </section>
  );
}
