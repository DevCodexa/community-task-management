export const PRODUCT_NAME = 'Turkish Tech Community';
export const COMMUNITY_NAME = 'Turkish Tech Community';
export const TTC_LOGO = '/branding/ttc-logo.png';
const retiredLocalLogo='/branding/ttc-logo.jpg';
const retiredLogo = 'https://raw.githubusercontent.com/Orion-Tech-Community/OrionTeam/refs/heads/main/1000232283.png';
const oldNames = new Set(['zentra work','zentrawork','orion','orion community','orion tech community','turkishteccommunity','turkish tech community','topluluk']);
export function brandSettings<T extends {app_name:string;app_subtitle:string;logo_url:string;dashboard_title:string;dashboard_subtitle:string}>(value:T):T {
 const name=(value.app_name??'').trim().toLowerCase();
 const legacySubtitle=['TTC Yönetim  Sistemi','TTC Yönetim Sistemi','Görev Yönetimi'];
 const oldTagline="TTC Yönetim Sistemi  takım yıldızlarının dijital DNA'sı...";
 return {...value,
  app_name:!name||oldNames.has(name)?PRODUCT_NAME:value.app_name,
  app_subtitle:!value.app_subtitle?.trim()||legacySubtitle.includes(value.app_subtitle)?COMMUNITY_NAME:value.app_subtitle,
  logo_url:!value.logo_url?.trim()||[retiredLogo,retiredLocalLogo].includes(value.logo_url.trim())?TTC_LOGO:value.logo_url,
  dashboard_title:!value.dashboard_title?.trim()||oldNames.has(value.dashboard_title.trim().toLowerCase())?PRODUCT_NAME:value.dashboard_title,
  dashboard_subtitle:value.dashboard_subtitle===oldTagline||!value.dashboard_subtitle?.trim()?'Topluluk görev yönetimine genel bakış':value.dashboard_subtitle,
 };
}
