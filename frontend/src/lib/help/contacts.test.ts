import { describe, expect, it } from "vitest";

import { CONTACTS, NATIONS } from "@/lib/help/contacts";

const ALL = Object.values(CONTACTS);

describe("who can help", () => {
  it.each(ALL)("$name was checked on a real day", ({ checked }) => {
    expect(checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(new Date(`${checked}T00:00:00Z`).toISOString().slice(0, 10)).toBe(checked);
    expect(Date.parse(checked)).toBeLessThanOrEqual(Date.now());
  });

  it.each(ALL)("$name has an official page over https", ({ link, nation }) => {
    expect(new URL(link).protocol).toBe("https:");
    expect([...NATIONS, "Great Britain", "United Kingdom"]).toContain(nation);
  });

  it("gives every nation its own consumer service, each with a phone number", () => {
    const services = [
      CONTACTS.england,
      CONTACTS.wales,
      CONTACTS.scotland,
      CONTACTS.northernIreland,
    ];
    expect(services.map(({ nation }) => nation)).toEqual(NATIONS);
    for (const { phone, link } of services) {
      expect(phone).toMatch(/^0[\d ]+$/);
      expect(link).toBeTruthy();
    }
  });
});
