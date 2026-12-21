import type { Hass } from "./model";

/** How much a counter grew since local midnight, from Home Assistant's statistics. */
export async function changeToday(hass: Hass, statisticId: string): Promise<number | undefined> {
  if (!hass.callWS) return undefined;
  const result = await hass.callWS<{ change?: number | null }>({
    type: "recorder/statistic_during_period",
    statistic_id: statisticId,
    fixed_period: { calendar: { period: "day" } },
    types: ["change"],
  });
  return typeof result?.change === "number" ? result.change : undefined;
}
