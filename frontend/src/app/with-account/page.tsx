import Page from "@/app/page";
import { withAccount } from "@/components/account/accountPart";
import { HeaderAccount } from "@/components/account/HeaderAccount";

export const instant = false;

export default withAccount(Page, <HeaderAccount />);
