export const HIDE_MONEY_KEY = "finance-hide-money";
export const HIDE_MONEY_ATTR = "data-hide-money";
export const MASK = "••••";

export const HIDE_MONEY_SCRIPT = `try{if(localStorage.getItem("${HIDE_MONEY_KEY}")==="1"){document.documentElement.setAttribute("${HIDE_MONEY_ATTR}","")}}catch(e){}`;
