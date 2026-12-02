import { describe, expect, it } from "vitest";
import { getCivilDateInTimezone } from "@/lib/domain/timezone";
import { calculateStreaks } from "@/lib/domain/scoring";

describe("timezone-streaks — fuso horário estrito e quebra de ofensiva", () => {
  it("converte corretamente virada de meia-noite entre UTC e America/Sao_Paulo", () => {
    // 2026-12-02 01:30 UTC ainda é 2026-12-01 22:30 em America/Sao_Paulo (-03:00)
    const instant = new Date("2026-12-02T01:30:00.000Z");
    expect(getCivilDateInTimezone(instant, "UTC")).toBe("2026-12-02");
    expect(getCivilDateInTimezone(instant, "America/Sao_Paulo")).toBe(
      "2026-12-01"
    );
  });

  it("mantém streak ativo se o usuário cumpriu ontem e ainda não leu hoje", () => {
    const result = calculateStreaks(
      ["2026-11-28", "2026-11-29", "2026-11-30"],
      "2026-12-01"
    );
    expect(result.currentStreak).toBe(3);
    expect(result.bestStreak).toBe(3);
  });

  it("zera currentStreak ao pular ontem, preservando bestStreak histórico", () => {
    const result = calculateStreaks(
      ["2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"],
      "2026-12-01"
    );
    expect(result.currentStreak).toBe(0);
    expect(result.bestStreak).toBe(5);
  });

  it("incrementa streak corretamente ao ler hoje após sequência anterior", () => {
    const result = calculateStreaks(
      ["2026-11-29", "2026-11-30", "2026-12-01"],
      "2026-12-01"
    );
    expect(result.currentStreak).toBe(3);
    expect(result.bestStreak).toBe(3);
  });
});
