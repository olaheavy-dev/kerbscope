// Every sentence about saving and My cars (#586), in one place, so that the owner can read them together. The API's
// own sentences about a limit come with its answer.

/** Chosen by the owner from pictures, 31 December 2026. */
export const SAVE = {
  car: "Save car",
  conversation: "Save conversation",
  saving: "Saving...",
  saved: "Saved",
  done: "Saved to My cars",
  view: "View",
  viewInMyCars: "View in My cars",
  signIn: {
    car: "Sign in to save this car",
    conversation: "Sign in to save this conversation",
    line: "Find it again on any device. No password needed.",
    button: "Sign in",
  },
  /** DVSA did not answer this time, and the API kept what it knew from before. */
  keptEarlier: "The MOT history could not be read this time, so My cars keeps your earlier result.",
  notIncluded: (names: string) => `Not included: ${names}.`,
} as const;

export const FAILED = {
  save: "Could not save just now. Try again.",
  load: "Could not load that just now. Try again.",
  delete: "Could not delete just now. Try again.",
  /** The page opened before anybody signed in, so the person has not seen in which account this would be saved. */
  otherAccount:
    "This browser is signed in to an account now. Check the email address at the top of the page, then try again.",
} as const;

export const MY_CARS = {
  name: "My cars",
  empty: {
    title: "No saved cars yet",
    line: "Check a car, then choose Save car. It stays here until you delete it.",
    button: "Check a car",
  },
  loading: "Loading your saved cars.",
  failed: {
    title: "We could not load your saved cars.",
    line: "They are still saved. Try again in a moment.",
  },
  signedOut: {
    title: "You are signed out",
    line: "Sign in again to see your saved cars.",
    button: "Sign in",
  },
  open: "Open",
  checkAgain: "Check again",
  general: "General answers",
  illustrations: "The pictures are illustrations, not your cars.",
  onlyNewest: "Only your newest cars are shown here.",
  notSavedYet: "Only answers are saved for this car. Check it again to save the car too.",
  noAnswerKept: "Check it again to see our answer.",
  noMotDate: "No current MOT date",
} as const;

export const OPENED = {
  loading: "Loading the saved answers.",
  failed: {
    title: "We could not load the saved answers.",
    line: "They are still saved. Try again in a moment.",
  },
  none: "No saved answers for this car. Ask about it in the chat, then choose Save conversation.",
  noneLeft: "No saved answers left here.",
  onlyNewest: "Only the newest answers are shown here.",
  asSaved: "Each answer is as it was on its date. The records can have changed since then.",
  recalls: "You saw this car's safety recalls. Check the car again to see them as they are now.",
  /** Approved for the chat (ChatCards.tsx). */
  letter: "Check this letter before you send it",
} as const;

const answers = (count: number) => (count === 1 ? "1 saved answer" : `${count} saved answers`);
export const savedAnswers = answers;

export const DELETE = {
  button: "Delete",
  busy: "Deleting...",
  cancel: "Cancel",
  /** Approved in #211. */
  final: "This cannot be undone.",
  car: (plate: string, count: number) =>
    count > 0 ? `Delete ${plate} and its ${answers(count)}?` : `Delete ${plate}?`,
  conversation: (count: number) =>
    count === 1
      ? "Delete this saved answer?"
      : `Delete this conversation and its ${answers(count)}?`,
  /** One conversation can be about two cars, or no car, and all of it goes. */
  everywhere: "All its answers go, also those about other cars or no car.",
  /** The same, in the window of the answers about no car. */
  everywhereGeneral: "All its answers go, also those about cars.",
  carDone: (plate: string) => `${plate} is deleted.`,
  conversationDone: "The conversation is deleted.",
} as const;
