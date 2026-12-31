import Page from "@/app/guides/how-to-read-a-used-cars-mot-history/page";
import { withAccount } from "@/components/account/accountPart";
import { HeaderAccount } from "@/components/account/HeaderAccount";

export { metadata } from "@/app/guides/how-to-read-a-used-cars-mot-history/page";

export const instant = false;

export default withAccount(Page, <HeaderAccount />);
