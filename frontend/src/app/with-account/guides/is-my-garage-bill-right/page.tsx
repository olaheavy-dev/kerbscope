import Page from "@/app/guides/is-my-garage-bill-right/page";
import { withAccount } from "@/components/account/accountPart";
import { HeaderAccount } from "@/components/account/HeaderAccount";

export { metadata } from "@/app/guides/is-my-garage-bill-right/page";

export const instant = false;

export default withAccount(Page, <HeaderAccount />);
