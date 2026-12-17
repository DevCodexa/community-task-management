export type EventConsent={privacy_url:string;consent_version:string;consent_text:string};
export function validEventConsent(c:EventConsent):boolean {
 if(!c.consent_version.trim()||c.consent_version.trim().length>50||!c.consent_text.trim()||c.consent_text.trim().length>2000||c.privacy_url.trim().length>2048)return false;
 try{const url=new URL(c.privacy_url.trim());return url.protocol==='https:'&&!url.username&&!url.password;}catch{return false}
}
export function publicEventContent(event:{public_description?:string;public_location?:string},saved?:{summary:string;location:string}|null){
 return {summary:event.public_description??saved?.summary??'',location:event.public_location??saved?.location??''};
}

// A draft is not a published consent contract. Only an existing publication keeps its terms.
export function publicationConsent(saved:(EventConsent&{state:string})|null,central:EventConsent):EventConsent {
 return saved&&saved.state!=='draft'?saved:central;
}
