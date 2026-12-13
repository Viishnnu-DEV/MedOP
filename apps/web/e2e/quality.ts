import {expect,type Page} from '@playwright/test';
import axe from 'axe-core';
declare global {interface Window {axe:typeof axe}}
export async function quality(page:Page,label:string){
 const original=page.viewportSize()!;
 await page.addScriptTag({content:axe.source});
 for(const colorScheme of ['light','dark'] as const){
   await page.emulateMedia({colorScheme,reducedMotion:'reduce'});
   await expect(page.locator('html')).toHaveAttribute('data-theme',colorScheme);
   for(const width of [320,390,768,1280,1440]){
     await page.setViewportSize({width,height:900});
     const excess=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
     expect.soft(excess,`${label} ${colorScheme} ${width}`).toBeLessThanOrEqual(0);
   }
   const violations=await page.evaluate(async()=>{
    const result=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
    return result.violations.map(v=>[v.id,v.nodes.slice(0,3).map(n=>[n.target,n.failureSummary])]);
   });
   if(violations.length)console.log(label,colorScheme,JSON.stringify(violations));
   expect.soft(violations,`${label} ${colorScheme}`).toEqual([]);
   const folder=process.env.OP_CAPTURE==='1'?'../../docs/screens':'test-results/screens';
   await page.screenshot({path:`${folder}/${label}-${colorScheme}.png`,animations:'disabled',fullPage:label!=='audit',style:'.foil img{filter:blur(8px)}'});
 }
 await page.setViewportSize(original);
}
