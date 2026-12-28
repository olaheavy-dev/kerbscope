import { compose } from "./compose";

export default function start() {
  let started = false;
  try {
    compose("up", "--detach", "--build", "--wait", "web");
    started = true;
  } finally {
    // The first error is the one to report, so a failure here is only printed.
    if (!started) {
      try {
        console.error(compose("logs", "--tail", "50"));
      } catch (error) {
        console.error(error);
      }
      try {
        compose("down", "--volumes");
      } catch (error) {
        console.error(error);
      }
    }
  }
}
