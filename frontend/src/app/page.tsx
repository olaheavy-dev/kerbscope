import { HeaderAccount } from "@/components/account/HeaderAccount";
import { ChatPage } from "@/components/chat/ChatPage";
import { FollowOneFault } from "@/components/home/FollowOneFault";
import { HowAnswers } from "@/components/HowAnswers";
import { Pricing } from "@/components/Pricing";
import { PAID_CHECKS_ON } from "@/lib/pricing";

export default function Home() {
  return (
    <ChatPage
      account={<HeaderAccount />}
      below={
        <>
          <FollowOneFault isPaidOn={PAID_CHECKS_ON} />
          <HowAnswers />
          <Pricing isPaidOn={PAID_CHECKS_ON} />
        </>
      }
    />
  );
}
