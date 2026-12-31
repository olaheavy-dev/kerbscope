import Page from "@/app/privacy/page";
import { withAccount } from "@/components/account/accountPart";
import { HeaderAccount } from "@/components/account/HeaderAccount";

export { metadata } from "@/app/privacy/page";

export default withAccount(Page, <HeaderAccount />);
