import { ChatPage } from "@/components/chat/ChatPage";
import { FollowOneFault } from "@/components/home/FollowOneFault";

export default function Home() {
  return <ChatPage below={<FollowOneFault />} />;
}
