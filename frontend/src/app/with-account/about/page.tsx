import Page from "@/app/about/page";
import { withAccount } from "@/components/account/accountPart";
import { HeaderAccount } from "@/components/account/HeaderAccount";

export { metadata } from "@/app/about/page";

export const instant = false;

export default withAccount(Page, <HeaderAccount />);
