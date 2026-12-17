import test from 'node:test';
import assert from 'node:assert/strict';
import {publicEventContent,validEventConsent} from '../src/lib/publicEventSettings.ts';
test('only intentionally public fields appear in registration publication',()=>{
 const internal={description:'private text',location:'secret meeting',drive_link:'private drive'};
 assert.deepEqual(publicEventContent(internal),{summary:'',location:''});
 assert.deepEqual(publicEventContent({...internal,public_description:'Public info',public_location:'Venue'}),{summary:'Public info',location:'Venue'});
 assert.deepEqual(publicEventContent(internal,{summary:'Existing published text',location:'Existing venue'}),{summary:'Existing published text',location:'Existing venue'});
});
test('new publications require actual configured consent and safe HTTPS URL',()=>{
 const c={privacy_url:'https://example.invalid/privacy',consent_version:'v1',consent_text:'Fixture consent'};
 assert.equal(validEventConsent(c),true);
 for(const privacy_url of ['','http://example.invalid','javascript:alert(1)','https://user:pass@example.invalid'])assert.equal(validEventConsent({...c,privacy_url}),false);
 assert.equal(validEventConsent({...c,consent_text:' '}),false);
});
