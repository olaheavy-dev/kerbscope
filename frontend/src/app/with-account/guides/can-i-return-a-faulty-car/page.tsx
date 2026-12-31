import Page from "@/app/guides/can-i-return-a-faulty-car/page";
import { withAccount } from "@/components/account/accountPart";
import { HeaderAccount } from "@/components/account/HeaderAccount";

export { metadata } from "@/app/guides/can-i-return-a-faulty-car/page";

export const instant = false;

export default withAccount(Page, <HeaderAccount />);
