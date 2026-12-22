import type { ComponentType } from "react";
import type { StationId } from "../data";
import { CratesControls, CratesStage } from "./crates";
import { DrumsControls, DrumsStage } from "./drums";
import { IndiaControls, IndiaStage } from "./india";
import { LinesControls, LinesStage } from "./lines";
import { SongControls, SongStage } from "./song";
import { TapeControls, TapeStage } from "./tape";
import { TempoControls, TempoStage } from "./tempo";
import { VinylControls, VinylStage } from "./vinyl";
import { WavesControls, WavesStage } from "./waves";

export const STAGES: Record<StationId, { Stage: ComponentType; Controls: ComponentType }> = {
  vinyl: { Stage: VinylStage, Controls: VinylControls },
  song: { Stage: SongStage, Controls: SongControls },
  drums: { Stage: DrumsStage, Controls: DrumsControls },
  lines: { Stage: LinesStage, Controls: LinesControls },
  waves: { Stage: WavesStage, Controls: WavesControls },
  crates: { Stage: CratesStage, Controls: CratesControls },
  tempo: { Stage: TempoStage, Controls: TempoControls },
  india: { Stage: IndiaStage, Controls: IndiaControls },
  tape: { Stage: TapeStage, Controls: TapeControls },
};
