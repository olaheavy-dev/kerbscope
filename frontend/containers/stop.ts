import { compose } from "./compose";

export default function stop() {
  compose("down", "--volumes");
}
