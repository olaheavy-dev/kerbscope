import { cleanup, render, waitFor } from "@testing-library/react";
import { BufferGeometry, Group } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLoader } from "@react-three/fiber";
import { ModelCar } from "./ModelCar";
import { placeOf } from "./place";
import { partGeometry } from "./realParts";

vi.mock("@react-three/fiber", () => ({
  useLoader: Object.assign(
    vi.fn(() => ({ scene: new Group() })),
    { clear: vi.fn() },
  ),
}));
vi.mock("./realParts", async (original) => ({
  ...(await original<typeof import("./realParts")>()),
  partGeometry: vi.fn(),
}));

describe.each(["Hatchback", "Saloon", "SUV", "Coupe", "Estate", "Van"] as const)(
  "the lit part on the %s",
  (archetype) => {
    const draw = (serious: boolean) => {
      const [zone, label] = ["front_left_brake", "Nearside front brake disc worn"];
      const pin = {
        id: "1",
        number: 1,
        zone,
        label,
        severity: serious ? "MAJOR" : "ADVISORY",
        place: placeOf(zone, label),
      };
      return render(
        <ModelCar
          archetype={archetype}
          paint="#123456"
          selected={pin}
          onReady={vi.fn()}
          onFailure={vi.fn()}
        />,
      );
    };

    beforeEach(() => {
      // These are 3D elements. The test page does not know them and says so.
      vi.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
      cleanup();
      document.documentElement.removeAttribute("style");
      delete document.documentElement.dataset.theme;
    });

    it("is drawn in the severity colour of the theme, and follows a change of theme", async () => {
      const root = document.documentElement;
      const themed = (warning: string, danger: string) => {
        root.style.setProperty("--color-status-warning", warning);
        root.style.setProperty("--color-status-danger", danger);
      };
      vi.mocked(partGeometry).mockReturnValue(new BufferGeometry());
      themed("#111111", "#222222");
      const { container, unmount } = draw(true);
      const glow = () => {
        const material = container.querySelector("mesh meshstandardmaterial");
        return [material?.getAttribute("color"), material?.getAttribute("emissive")];
      };
      expect(glow()).toEqual(["#222222", "#222222"]);
      expect(useLoader).toHaveBeenCalledWith(
        expect.anything(),
        expect.stringContaining(archetype.toLowerCase() + ".glb"),
      );

      themed("#333333", "#444444");
      root.dataset.theme = "light";
      await waitFor(() => expect(glow()).toEqual(["#444444", "#444444"]));
      unmount();

      const advisory = draw(false).container.querySelector("mesh meshstandardmaterial");
      expect(advisory?.getAttribute("color")).toBe("#333333");
    });

    it("is not drawn when the MOT text does not place it", () => {
      vi.mocked(partGeometry).mockReturnValue(null);
      expect(draw(true).container.querySelector("mesh")).toBeNull();
    });
  },
);
