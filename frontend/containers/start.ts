import { compose } from "./compose";

export default function start() {
  try {
    compose("up", "--detach", "--build", "--wait", "web");
  } catch (error) {
    console.error(compose("logs", "--tail", "50"));
    compose("down", "--volumes");
    throw error;
  }
}
