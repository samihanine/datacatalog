import { parseLink } from "@shared/links";
import { beforeEach, expect, test, vi } from "vitest";

const get = vi.fn();
vi.mock("./live", () => ({ liveSource: { get } }));
const { portalUrl, portalUrls } = await import("./portal");

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const inApp = (app: number, report: number, rest = "") =>
  `https://app.powerbi.com/groups/me/apps/${id(app)}/reports/${id(report)}${rest}`;
const open = (url: string) => portalUrl(parseLink(url) as NonNullable<ReturnType<typeof parseLink>>);

beforeEach(() => get.mockReset());

test("a report of an app opens with the id of its copy, whichever id was given", async () => {
  get.mockResolvedValue({ value: [{ id: id(11), originalReportId: id(1) }] });
  expect(await open(inApp(90, 1, "/page1"))).toBe(inApp(90, 11, "/page1"));
  expect(await open(inApp(90, 11))).toBe(inApp(90, 11));
  expect(await open(`https://app.powerbi.com/reportEmbed?reportId=${id(1)}&appId=${id(90)}`)).toBe(inApp(90, 11));
  expect(get).toHaveBeenCalledTimes(1);
});

test("a report the app does not list opens on its own, and the list is asked again after a failure", async () => {
  get
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue({ value: [{ id: id(11), originalReportId: id(1) }] });
  const alone = await open(inApp(91, 1, "/page1"));
  expect(alone).toContain("/reportEmbed?");
  expect(parseLink(alone)).toMatchObject({ report: id(1), app: id(91), page: "page1" });
  expect(await open(inApp(91, 1))).toBe(inApp(91, 11));
});

test("a workspace report and any other address are left alone", async () => {
  const workspace = `https://app.powerbi.com/groups/${id(5)}/reports/${id(1)}/page1`;
  const to = await portalUrls([workspace, "https://example.com", undefined]);
  expect([to(workspace), to("https://example.com"), to(undefined)]).toEqual([
    workspace,
    "https://example.com",
    undefined,
  ]);
  expect(get).not.toHaveBeenCalled();
});
