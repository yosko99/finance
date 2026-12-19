/**
 * Internal dependencies
 */
import accounts from "./accounts";
import auth from "./auth";
import common from "./common";
import dashboard from "./dashboard";
import portfolio from "./portfolio";
import property from "./property";

const bg: Record<string, string> = { ...common, ...dashboard, ...accounts, ...portfolio, ...property, ...auth };

export default bg;
