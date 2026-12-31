import Page from "@/app/guides/page";
import { withAccount } from "@/components/account/accountPart";
import { HeaderAccount } from "@/components/account/HeaderAccount";

export { metadata } from "@/app/guides/page";

export default withAccount(Page, <HeaderAccount />);
