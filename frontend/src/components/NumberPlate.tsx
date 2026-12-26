export function NumberPlate({ plate }: { plate: string }) {
  return (
    <span className="bg-plate-bg inline-flex shrink-0 items-stretch overflow-hidden rounded-sm">
      <span
        aria-hidden="true"
        className="bg-plate-blue flex items-center px-2 text-xs font-bold text-white"
      >
        UK
      </span>
      <span className="text-plate-ink px-3 py-1.5 font-mono text-base font-bold tracking-wider">
        {plate}
      </span>
    </span>
  );
}
