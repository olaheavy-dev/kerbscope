import { Car, ScenePanel } from "@/components/BeamPictures";
import { CalendarCheckIcon, CarIcon, GaugeIcon, PoundIcon } from "@/components/Icons";
import { LOGO_CAR_BODY } from "@/components/Logo";
import type { FinanceReport } from "@/lib/finance/financeForm";
import { layRoad, POST_WIDTH, type RoadPart, SIGN_WIDTH } from "@/lib/finance/road";

// The agreement as a road (#551). Each sign has the icon of its line on the card.

const SIGNS = [PoundIcon, CalendarCheckIcon, CarIcon];

/** Before a check: the three parts of an agreement as signs. There are no figures yet, so the steps are equal. */
export const FinanceStartPanel = () => (
  <ScenePanel
    band="-20 -2 380 176"
    side="24 -6 288 180"
    road={142}
    beam="M199 -1000V-60L34 142H306L249 -60V-1000Z"
    sideBeam="M225 -1000V-290L34 142H306L262 -290V-1000Z"
    behind={Array.from({ length: 27 }, (_, index) => (
      <rect
        key={index}
        x={28 + (index - 9) * 56}
        y="157"
        width="40"
        height="4"
        rx="2"
        className="fill-scene-sign"
      />
    ))}
  >
    {SIGNS.map((Icon, index) => (
      <g key={index} data-sign transform={`translate(${134 + index * 52} 62)`}>
        <path d="M0 20V80" strokeWidth="4" className="stroke-scene-road" />
        <circle r="21" strokeWidth="3" className="stroke-scene-sky fill-white" />
        <svg x="-11" y="-11" width="22" height="22" className="text-scene-sky">
          <Icon className="" />
        </svg>
      </g>
    ))}
    <g data-car>
      <Car x={48} scale={2} road={142} />
    </g>
  </ScenePanel>
);

const iconOf = ({ name, isOnlyAFee }: RoadPart) =>
  name === "monthly" ? CalendarCheckIcon : name === "end" && !isOnlyAFee ? CarIcon : PoundIcon;

const CAR_WIDTH = 44;

/**
 * The answer on our blue, over the agreement as a road. The signs stand behind the road and the car drives on it, lower
 * in the picture, so it covers no sign at any amount. The drawing has sizes in px: very large letters leave it its room.
 */
export function ResultRoad({
  report,
  headline,
  about,
}: {
  report: FinanceReport;
  headline: string;
  about: string;
}) {
  const { parts, paid } = layRoad(report);
  return (
    <div className="bg-scene-sky overflow-hidden rounded-md text-white">
      <div className="flex flex-col gap-1 px-[20px] py-4">
        <p className="text-2xl leading-tight font-bold tracking-[-0.01em] text-balance break-words">
          {headline}
        </p>
        {about ? <p className="text-base text-pretty">{about}</p> : null}
      </div>
      {parts.length > 0 ? (
        <div
          data-road
          aria-hidden="true"
          className="bg-scene-sky relative h-[132px] forced-color-adjust-none"
        >
          <div className="bg-scene-road absolute inset-x-0 bottom-0 h-[70px]" />
          <div className="absolute inset-x-[20px] inset-y-0">
            {parts.map((part) => {
              const { name, from, share, signAt } = part;
              const Icon = iconOf(part);
              return (
                <div key={name}>
                  {signAt === null ? null : (
                    <span
                      data-sign={name}
                      style={{ left: `${signAt}%`, width: SIGN_WIDTH }}
                      className="absolute bottom-[70px] flex -translate-x-1/2 flex-col items-center"
                    >
                      <span className="text-scene-sky grid aspect-square w-full place-items-center rounded-full bg-white">
                        <Icon className="h-[20px] w-[20px]" />
                      </span>
                      <span
                        data-post
                        style={{ width: POST_WIDTH }}
                        className="bg-logo-beam h-[24px]"
                      />
                    </span>
                  )}
                  <span
                    data-stretch={name}
                    style={{ left: `${from}%`, width: `${share}%` }}
                    className="absolute bottom-[32px] h-[6px]"
                  >
                    {/* The space at both ends is the edge between two parts. */}
                    <span className="bg-scene-stretch absolute inset-x-px inset-y-0 overflow-hidden rounded-full">
                      <span
                        data-paid
                        className="absolute inset-y-0 left-0 bg-white"
                        style={{
                          width: `${Math.max(0, Math.min(100, ((paid - from) / share) * 100))}%`,
                        }}
                      />
                    </span>
                  </span>
                </div>
              );
            })}
            {/* Halfway, under the road, with the icon of its line on the card. */}
            <span
              data-halfway
              className="absolute bottom-[4px] left-1/2 flex -translate-x-1/2 flex-col items-center"
            >
              <span className="bg-logo-beam h-[6px] w-[3px]" />
              <GaugeIcon className="text-logo-beam h-[18px] w-[18px]" />
            </span>
            {/* A little above the road, so that a pale car does not melt into the white part. */}
            <svg
              data-car
              viewBox="5 16.4 28.8 13"
              style={{
                width: CAR_WIDTH,
                left: `calc((100% - ${CAR_WIDTH}px) * ${paid / 100})`,
              }}
              className="fill-logo-beam absolute bottom-[40px]"
            >
              <path fillRule="evenodd" d={LOGO_CAR_BODY} />
              <circle cx="12" cy="27.2" r="2.2" />
              <circle cx="26.3" cy="27.2" r="2.2" />
            </svg>
          </div>
        </div>
      ) : null}
    </div>
  );
}
