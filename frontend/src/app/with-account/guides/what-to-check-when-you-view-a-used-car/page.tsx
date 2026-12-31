import Page from "@/app/guides/what-to-check-when-you-view-a-used-car/page";
import { withAccount } from "@/components/account/accountPart";
import { HeaderAccount } from "@/components/account/HeaderAccount";

export { metadata } from "@/app/guides/what-to-check-when-you-view-a-used-car/page";

export const instant = false;

export default withAccount(Page, <HeaderAccount />);
