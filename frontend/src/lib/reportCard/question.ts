/**
 * A request for the report card, which needs no AI. A PDF or a picture of something else, such as a letter, a quote or
 * the V5C, goes to the assistant.
 */
export function isReportCardQuestion(text: string): boolean {
  if (
    /\b(?:letter|quotes?|invoice|v5c?|logbook|photos?|certificate|dealer|garage|seller|recall\w*)\b/i.test(
      text,
    )
  ) {
    return false;
  }
  if (/\breport cards?\b/i.test(text)) return true;
  return (
    /\b(?:save|download|print|share|export|make|create|send)\b/i.test(text) &&
    /\b(?:report|results?|pdf|picture|summary)\b/i.test(text) &&
    /\b(?:car|van|this|it|me|results?|report)\b/i.test(text)
  );
}
