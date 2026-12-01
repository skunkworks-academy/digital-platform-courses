import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const require=createRequire(resolve(process.env.SKW_BROWSER_QA_ROOT||'.','package.json'));
const {chromium}=require('playwright');
const origin=process.env.SKW_STUDIO_TEST_ORIGIN||'http://127.0.0.1:4178';
const paths=['it-support/labs/lab-01','microsoft-productivity/labs/lab-02','ai/modules/01'];
const browser=await chromium.launch({headless:true});
let checked=0;
async function isolate(context){
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    return url.origin===origin?route.continue():route.abort();
  });
}
try {
  // Validate the actual static build with scripting disabled: SSR must never
  // expose controls that appear interactive but cannot handle activation.
  const staticContext=await browser.newContext({javaScriptEnabled:false});
  await isolate(staticContext);
  const staticPage=await staticContext.newPage();
  for(const path of paths){
    const response=await staticPage.goto(origin+'/digital-platform-courses/beginner/'+path+'/');
    assert.ok(response?.ok(),path+' failed to load');
    const studio=staticPage.locator('#learning-studio');
    assert.equal(await studio.getAttribute('data-studio-ready'),'false');
    assert.equal(await studio.getAttribute('aria-busy'),'true');
    const controls=studio.locator('button');
    assert.ok(await controls.count()>0);
    for(const button of await controls.all())assert.ok(await button.isDisabled(),path+' enabled before hydration');
  }
  await staticContext.close();
  for(const viewport of [{width:390,height:844},{width:1280,height:900}]){
    const context=await browser.newContext({viewport});
    await isolate(context);
    const page=await context.newPage();
    for(const path of paths){
      const response=await page.goto(origin+'/digital-platform-courses/beginner/'+path+'/',{waitUntil:'domcontentloaded'});
      assert.ok(response?.ok(),path+' failed to load');
      const studio=page.locator('#learning-studio[data-studio-ready="true"][aria-busy="false"]');
      await studio.waitFor({state:'visible',timeout:20000});
      const card=studio.locator('button.studioFlip').first();
      assert.ok(await card.isEnabled(),path+' not enabled after hydration');
      assert.equal(await card.getAttribute('aria-pressed'),'false');
      await card.press('Enter');
      await card.and(page.locator('[aria-pressed="true"]')).waitFor({timeout:5000});
      await card.press('Space');
      await card.and(page.locator('[aria-pressed="false"]')).waitFor({timeout:5000});
      checked++;
    }
    await context.close();
  }
} finally {await browser.close();}
console.log('Studio hydration acceptance passed: 3 static SSR cases and '+checked+' keyboard cases.');
