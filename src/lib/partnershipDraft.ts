const KEY='zentra.partnership-draft.v1';
type SavedDraft<T>={owner:string;category:string;editing:string|null;draft:T};
let fallback:SavedDraft<unknown>|null=null;
export function retainPartnershipDraftOwner(owner:string|null) {
  if(fallback&&fallback.owner!==owner)fallback=null;
  try {const raw=sessionStorage.getItem(KEY);if(raw&&JSON.parse(raw).owner!==owner)sessionStorage.removeItem(KEY);}catch{try{sessionStorage.removeItem(KEY)}catch{/* storage blocked */}}
}
export function readPartnershipDraft<T>(owner:string):SavedDraft<T>|null {
  retainPartnershipDraftOwner(owner);
  try {const raw=sessionStorage.getItem(KEY);if(raw){const value=JSON.parse(raw);if(value.owner===owner&&value.draft&&typeof value.draft==='object')return value;}}catch{/* fall back to current session memory */}
  return fallback?.owner===owner?fallback as SavedDraft<T>:null;
}
export function writePartnershipDraft<T>(value:SavedDraft<T>) {
  fallback=value;
  try{sessionStorage.setItem(KEY,JSON.stringify(value))}catch{/* memory survives route changes */}
}
export function clearPartnershipDraft(owner:string) {
  if(fallback?.owner===owner)fallback=null;
  try{const raw=sessionStorage.getItem(KEY);if(raw&&JSON.parse(raw).owner===owner)sessionStorage.removeItem(KEY)}catch{/* storage blocked */}
}
