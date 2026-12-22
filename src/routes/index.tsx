import { createFileRoute } from "@tanstack/react-router";
import Hero from "@/components/hero/Hero";
import { Crossfade } from "@/components/sections/Crossfade";
import { End } from "@/components/sections/End";
import { Grooves } from "@/components/sections/Grooves";
import { Plans } from "@/components/sections/Plans";
import { Questions } from "@/components/sections/Questions";
import { Refunds } from "@/components/sections/Refunds";
import { Steps } from "@/components/sections/Steps";
import { NowPlaying } from "@/components/ui/NowPlaying";
import { SmoothScroll } from "@/components/ui/SmoothScroll";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  return (
    <>
      <a className="skip" href="#plans">Skip to plans and pricing</a>
      <SmoothScroll />
      <Hero />
      <main>
        <Plans />
        <Steps />
        <Grooves />
        <Refunds />
        <Crossfade />
        <Questions />
      </main>
      <End />
      <NowPlaying />
    </>
  );
}
