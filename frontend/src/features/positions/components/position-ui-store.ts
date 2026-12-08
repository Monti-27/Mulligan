"use client";

import { create } from "zustand";

/**
 * UI-only state shared by the chart and the positions list (no server data lives here):
 * which position the chart focuses, which mulligans this tab requested, and the mulligan moments
 * currently playing (rewind, count-down, receipt).
 */
export interface MulliganMoment {
  position: string;
  symbol: string;
  side: "long" | "short";
  entryPriceE8: string;
  exitPriceE8: string;
  openedAt: number;
  /** When the mulligan filled. */
  closedAt: number;
  /** Realized pnl at mulligan (signed base units), the number the P&L counts back from. */
  pnl: string;
  refund: string;
  /** Increments per moment so the chart replays even for the same position. */
  id: number;
}

interface PositionUiState {
  selected: string | null;
  requestedMulligans: Record<string, true>;
  moments: Record<string, MulliganMoment>;
  nextId: number;
  select(address: string | null): void;
  markMulliganRequested(address: string): void;
  startMoment(moment: Omit<MulliganMoment, "id">): void;
  dismissMoment(address: string): void;
}

export const usePositionUi = create<PositionUiState>()((set) => ({
  selected: null,
  requestedMulligans: {},
  moments: {},
  nextId: 1,
  select: (selected) => set({ selected }),
  markMulliganRequested: (address) => set((s) => ({ requestedMulligans: { ...s.requestedMulligans, [address]: true } })),
  startMoment: (moment) =>
    set((s) => {
      const rest = { ...s.requestedMulligans };
      delete rest[moment.position];
      return { moments: { ...s.moments, [moment.position]: { ...moment, id: s.nextId } }, nextId: s.nextId + 1, requestedMulligans: rest };
    }),
  dismissMoment: (address) =>
    set((s) => {
      const rest = { ...s.moments };
      delete rest[address];
      return { moments: rest };
    }),
}));
