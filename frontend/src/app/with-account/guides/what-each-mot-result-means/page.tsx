import Page from "@/app/guides/what-each-mot-result-means/page";
import { withAccount } from "@/components/account/accountPart";
import { HeaderAccount } from "@/components/account/HeaderAccount";

export { metadata } from "@/app/guides/what-each-mot-result-means/page";

export const instant = false;

export default withAccount(Page, <HeaderAccount />);
