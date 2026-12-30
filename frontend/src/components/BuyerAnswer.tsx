const NOT_CHECKED = [
  {
    title: "Outstanding finance",
    text: "If finance is still owed, the lender may own the car.",
  },
  {
    title: "Stolen or written off",
    text: "We do not have these records. Get a full history check before you pay.",
  },
  {
    title: "How it drives today",
    text: "An MOT shows the car on the day of the test. See it before you pay. Drive it only when that is safe and legal.",
  },
];

/** Always shown, so a good answer never looks like a full history check. */
export function NotChecked() {
  return (
    <section
      aria-labelledby="not-checked"
      className="border-border-primary bg-bg-secondary flex flex-col gap-3 rounded-lg border p-4 sm:p-6"
    >
      <h2 id="not-checked" className="text-text-primary text-xl font-bold">
        What we did not check
      </h2>
      <ul className="flex flex-col gap-4">
        {NOT_CHECKED.map(({ title, text }) => (
          <li key={title}>
            <p className="text-text-primary text-base font-semibold">{title}</p>
            <p className="text-text-secondary text-sm leading-relaxed">{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
