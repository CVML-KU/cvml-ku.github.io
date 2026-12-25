import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {startServer} from './serve.mjs';
import {readLibrary,selected,citation} from './library.mjs';
const papers=await readLibrary();
const featured=selected(papers);
const archive='publications.html';
const {featuredFigures}=JSON.parse(await readFile(resolve(import.meta.dirname,'../data/site.json')));
const people=JSON.parse(await readFile(resolve(import.meta.dirname,'../data/people.json')));
const alumni=JSON.parse(await readFile(resolve(import.meta.dirname,'../data/alumni.json')));
const directory=resolve(import.meta.dirname,'../.qa');
await mkdir(directory,{recursive:true});
const hosted=await startServer({port:0});
const nested=await startServer({port:0,basePath:'/preview/cvmi-ku'});
const browser=await chromium.launch({channel:'msedge',headless:true});
const errors=[],failures=[];
let layouts=0;
try{
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  const page=await context.newPage();
  page.on('pageerror',(error)=>errors.push(error.message));
  page.on('console',(message)=>{if(message.type()==='error')errors.push(message.text());});
  page.on('response',(response)=>{if(response.status()>=400)failures.push(response.status()+' '+response.url());});
  async function ready(){
    await page.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.all([...document.images].filter((image)=>image.hasAttribute('src')).map(async(image)=>{image.loading='eager';await image.decode();}));
    });
    for (const family of ['Inter','Newsreader']) {
      assert(await page.evaluate(name=>[...document.fonts].some(font=>font.family===name && font.status==='loaded'),family),family+' did not load');
    }
  }
  async function screenshot(name,fullPage=true){
    await ready();
    await page.evaluate(()=>{document.activeElement?.blur();scrollTo({top:0,behavior:'instant'});});
    await page.screenshot({path:resolve(directory,name+'.png'),fullPage});
  }
  assert.equal((await page.goto(hosted.url)).status(),200);
  await ready();
  assert.deepEqual(await page.locator('[data-paper]').evaluateAll(cards=>cards.map(c=>c.dataset.id)),featured.map(p=>p.id));
  assert.equal(await page.locator('#publications .pub-grid').count(),1);
  assert.equal(await page.getByRole('link',{name:'View all publications'}).getAttribute('href'),archive);
  assert.equal(await page.locator('.authors>*').count(),0,'Authors should all have the same styling');
  assert.equal(await page.locator('[data-person]').count(),people.length);
  for(const person of people){
    const profile=page.locator('[data-person="'+person.id+'"]');
    assert.equal(await profile.getByRole('heading').textContent(),person.name);
    assert.equal(await profile.locator('.person-role').textContent(),person.role);
    const urls=await profile.getByRole('link').evaluateAll(links=>links.map(link=>link.getAttribute('href')));
    assert.deepEqual(urls,person.links.map(link=>link.url),'Unexpected profile links for '+person.id);
    assert.equal(await profile.locator('.portrait img').count(),person.image ? 1 : 0,'Unexpected profile photo for '+person.id);
    assert.equal(await profile.locator('.person-affiliation').count(),0,'Profile cards should omit repeated institutional affiliations');
  }
  const profileRoles=await page.locator('#people .person-role').allTextContents();
  const roles=['Principal Investigator','Faculty Member','Postdoctoral Researcher','PhD Student',"Master's Student",'Research Associate'];
  assert.deepEqual(profileRoles,roles.flatMap(role=>people.filter(person=>person.role===role).map(()=>role)),'Team profiles should follow the requested role order');
  const vision=page.getByRole('group',{name:'Figures from our publications',exact:true});
  assert.equal(await vision.getByRole('link').count(),featuredFigures.length);
  for(const {paper,label,alt,panel} of featuredFigures){
    const source=papers.find(item=>item.id===paper);
    const link=vision.locator('a[href="publications.html#paper-'+paper+'"]');
    assert.equal(await link.locator('.study-label').textContent(),label);
    const figure=link.getByRole('img',{name:alt,exact:true});
    assert(await figure.isVisible(),'Missing featured image for '+paper);
    assert.equal(await figure.getAttribute('src'),'assets/previews/'+paper+'-panel.webp');
    assert.deepEqual(await figure.evaluate(image=>[image.naturalWidth,image.naturalHeight]),panel.slice(2));
    assert(source && source.imageKind!=='document');
  }
  const visionBounds=await vision.boundingBox();
  await page.mouse.move(visionBounds.x+visionBounds.width*.8,visionBounds.y+visionBounds.height*.3);
  assert.notEqual(await vision.evaluate((node)=>node.style.getPropertyValue('--vision-tilt-y')),'','Hero does not respond to the pointer');
  await page.mouse.move(20,100);
  assert.equal(await vision.evaluate((node)=>node.style.getPropertyValue('--vision-tilt-y')),'','Hero tilt did not reset after pointer exit');
  const scan=vision.locator('.vision-scan');
  const scanBefore=await scan.evaluate((node)=>getComputedStyle(node).transform);
  await page.waitForTimeout(160);
  assert.notEqual(await scan.evaluate((node)=>getComputedStyle(node).transform),scanBefore,'Hero scan animation did not start');
  assert.equal(await page.locator('#people .people-grid').count(),1,'Current team should share one grid');
  assert.equal(await page.locator('#people .people-grid>[data-person]').count(),people.length);
  assert.equal(await page.locator('.people-group, .group-label').count(),0,'Leadership and member sections should be removed');
  assert.equal(await page.locator('#alumni').count(),alumni.length ? 1 : 0,'Hide the alumni section when the list is empty');
  if(alumni.length)assert(await page.locator('#alumni').getByRole('heading',{name:'Alumni',exact:true}).isVisible());
  assert.equal(await page.locator('[data-alumnus]').count(),alumni.length);
  for(const person of alumni){
    const entry=page.locator('#alumni [data-alumnus="'+person.id+'"]');
    assert.equal(await entry.locator('.alumni-name').innerText(),person.name);
    if(person.affiliation)assert.equal(await entry.locator('.alumni-workplace').innerText(),person.affiliation);
    const urls=await entry.getByRole('link').evaluateAll(links=>links.map(link=>link.getAttribute('href')));
    assert.deepEqual(urls,[person.url,...(person.links || []).map(link=>link.url)].filter(Boolean),'Unexpected alumni links for '+person.id);
  }
  const expectedFields=[
    ['xray-ct-security','Automated Threat Detection in X-ray and CT Imagery for Advanced Border and Access Security','xray'],
    ['digital-pathology','Computer Vision for Digital Pathology','analyze'],
    ['radiology','Radiology Medical Image Analysis','radiology'],
    ['crowd-tracking','Intruder Detection and Tracking in a Uniform Appearance Crowd','intruder-detection'],
    ['flare-analytics','Vision-Based Flare Analytics','flare-analytics'],
    ['smart-farming','Computer Vision for Smart Farming','smart-farming'],
    ['speech-audio','Speech Audio Analytics','audio-analytics'],
  ];
  assert.equal(await page.locator('[data-research-field]').count(),expectedFields.length,'Current Activity fields are missing');
  for(const [id,name,fragment] of expectedFields){
    const field=page.locator('[data-research-field="'+id+'"]');
    const control=field.getByRole('button');
    if (await control.getAttribute('aria-expanded')==='false') await control.click();
    assert.equal(await control.getAttribute('aria-expanded'),'true');
    assert.equal(await page.locator('.field-panel:visible').count(),1);
    assert(await field.getByRole('heading',{name,exact:true}).isVisible(),'Missing research field: '+name);
    assert.equal(await field.getByRole('link',{name:/^Research details/}).getAttribute('href'),'https://naoufelwerghi.net/research#'+fragment);
  }
  await page.keyboard.press('Home');
  assert(await page.locator('[data-research-field="xray-ct-security"]').getByText('Autonomous Baggage Security Systems',{exact:true}).isVisible());
  await page.goto(hosted.url+'?keyboard');
  await ready();
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(':focus').textContent(),'Skip to content');
  await screenshot('home-desktop');
  await screenshot('hero-desktop',false);
  await page.locator('#about').screenshot({path:resolve(directory,'hero-section-desktop.png'),style:'.site-header,.skip-link{visibility:hidden!important}'});
  await page.locator('#research').screenshot({path:resolve(directory,'research-desktop.png')});
  await page.locator('[data-paper]').first().screenshot({path:resolve(directory,'publication-card.png')});
  await page.locator('#publications').screenshot({path:resolve(directory,'publications-desktop.png'),style:'.site-header,.skip-link{visibility:hidden!important}'});
  await page.locator('#people').screenshot({path:resolve(directory,'people-desktop.png'),style:'.site-header,.skip-link{visibility:hidden!important}'});
  const background=page.locator('.page-background');
  assert.equal(await background.count(),1);
  assert.equal(await page.locator('main .page-background').count(),0,'Background is still confined to the content section');
  assert.equal(await page.getByRole('button',{name:/play animation|pause animation/i}).count(),0,'Animation controls should be removed');
  assert.equal(await background.getAttribute('aria-hidden'),'true');
  assert.equal(await background.evaluate((node)=>getComputedStyle(node).position),'fixed');
  assert.equal(await background.evaluate((node)=>getComputedStyle(node).pointerEvents),'none','Background intercepts clicks');
  await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  const crystal=page.locator('.ambient-crystal').first();
  const before=await crystal.evaluate((node)=>getComputedStyle(node).transform);
  await page.waitForTimeout(240);
  assert.notEqual(await crystal.evaluate((node)=>getComputedStyle(node).transform),before,'Background animation did not start automatically');
  await page.locator('#people').scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.querySelector('.vision-visual').classList.contains('is-resting'));
  const profile=page.locator('.person-card').first();
  const portrait=profile.locator('.portrait');
  const restingPortrait=await portrait.boundingBox();
  await profile.hover({position:{x:24,y:34}});
  const glowX=await profile.evaluate(el=>el.style.getPropertyValue('--glow-x'));
  await profile.hover({position:{x:94,y:92}});
  assert.notEqual(await profile.evaluate(el=>el.style.getPropertyValue('--glow-x')),glowX,'Profile light should follow the pointer');
  await profile.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished)));
  const raisedPortrait=await portrait.boundingBox();
  assert(raisedPortrait.width>restingPortrait.width && raisedPortrait.y<restingPortrait.y,'Profile portrait should lift and enlarge');
  assert(Math.abs(raisedPortrait.width-raisedPortrait.height)<1,'Portrait should stay circular');
  const arrow=page.locator('.alumni-affiliation [aria-hidden]').first();
  if(await arrow.count()){
    const entry=page.locator('.alumni-chip').filter({has:page.locator('.alumni-affiliation')}).first();
    const restingArrow=await arrow.boundingBox();
    await entry.hover();
    await entry.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished)));
    assert((await arrow.boundingBox()).x>restingArrow.x,'Alumni arrow should move toward the workplace');
  }
  await page.mouse.move(20,100);
  assert.equal(await scan.evaluate((node)=>getComputedStyle(node).animationPlayState),'paused','Hero animation should rest when offscreen');
  const bounds=await background.boundingBox();
  assert(Math.abs(bounds.y)<1,'Background moved away when scrolling beyond About');
  assert.equal(Math.round(bounds.height),1000);
  assert.equal(await crystal.evaluate((node)=>getComputedStyle(node).animationPlayState),'running','Background stopped after scrolling');
  async function checkArchive(url){
    await page.locator('main > .archive h1').waitFor();
    assert.equal(page.url(),url,'Opening the archive should keep the homepage address');
    assert.deepEqual(await page.locator('[data-paper]').evaluateAll(cards=>cards.map(c=>c.dataset.id)),papers.map(p=>p.id));
    assert.equal(await page.locator('#main-nav [aria-current=page]').textContent(),'Publications');
    assert.equal(await page.locator('h1').count(),1);
  }
  const publicationsLink=page.locator('#main-nav [data-section="publications"]');
  const homeUrl=page.url();
  await publicationsLink.click();
  await checkArchive(homeUrl);
  assert.equal(await page.locator('[data-paper]:visible').count(),papers.length);
  await page.locator('[data-figure]').first().click();
  assert(await page.locator('.figure-dialog').isVisible());
  await page.keyboard.press('Escape');
  await page.locator('.citation summary').first().click();
  assert(await page.locator('.citation [data-copy]').first().isVisible());
  await page.goBack();
  await page.locator('.hero').waitFor();
  assert.equal(page.url(),homeUrl);
  assert.equal(await page.locator('[data-paper]').count(),featured.length);
  await page.goForward();
  await checkArchive(homeUrl);
  await page.locator('.brand').click();
  await page.locator('.hero-actions .primary').click();
  await checkArchive(homeUrl);
  await page.locator('#main-nav [data-section="research"]').click();
  await page.locator('#research').getByRole('link',{name:'View publications',exact:true}).click();
  await checkArchive(homeUrl);
  await page.goto(hosted.url+archive+'?area=medical&year=2025&q=Assefa#publications');
  assert.deepEqual(await page.locator('[data-paper]').evaluateAll(cards=>cards.map(card=>card.dataset.id)),papers.map(p=>p.id));
  assert.equal(await page.locator('.authors>*').count(),0);
  assert.equal(await page.locator('#publications input, #publications select, [data-area-filter], [data-publication-group]').count(),0);
  const groups=Map.groupBy(papers,p=>p.year);
  assert.deepEqual(await page.locator('.pub-year').evaluateAll(years=>years.map(y=>[Number(y.querySelector('h2').textContent),y.querySelectorAll('[data-paper]').length])),[...groups].map(([year,items])=>[year,items.length]));
  await page.locator('[data-figure]').first().click();
  assert(await page.locator('.figure-dialog').isVisible());
  await page.locator('.dialog-image').evaluate((image)=>image.decode());
  const firstFigure=page.locator('[data-figure]').first();
  const firstFigureId=await firstFigure.evaluate(link=>link.closest('[data-paper]').dataset.id);
  assert.equal(await page.locator('.dialog-image').getAttribute('src'),figurePath(papers.find(p=>p.id===firstFigureId)),'Zoom should use the original figure');
  await page.keyboard.press('Escape');
  assert(!(await page.locator('.figure-dialog').isVisible()));
  assert(await page.locator('[data-figure]').first().evaluate((node)=>node===document.activeElement),'Dialog did not return focus');
  function figurePath(p){return p.localFigure?'assets/papers/'+p.id+'-full.webp':'assets/'+p.image;}
  const widths=[1920,1440,940,820,768,390,320];
  for(const width of widths){
    await page.setViewportSize({width,height:900});
    for(const route of ['',archive]){
      assert.equal((await page.goto(hosted.url+route)).status(),200);
      await ready();
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      assert(overflow<=1,'Horizontal overflow on '+route+' at '+width+'px: '+overflow);
      assert(await page.locator('h1').isVisible());
      if(route===archive){
        const geometry=await page.locator('[data-paper]').evaluateAll(cards=>cards.map(card=>{
          const rect=q=>card.querySelector(q).getBoundingClientRect().toJSON();
          return {box:card.getBoundingClientRect().toJSON(),image:rect('.pub-figure'),title:rect('h3')};
        }));
        for(const [i,{box,image,title}] of geometry.entries()){
          if(i)assert(box.top>=geometry[i-1].box.bottom-1,'Archive rows overlap');
          if(width>610)assert(title.left>image.right && image.width>=140);
          else assert(title.top>=image.bottom);
        }
        await page.locator('summary').first().click();
        assert(await page.locator('details[open] code').isVisible());
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'BibTeX overflow at '+width);
        if(width===1440||width===390)await screenshot('archive-'+width,false);
        layouts++;
        continue;
      }
      assert.equal(await page.locator('h1').evaluate(node=>Math.round(node.offsetHeight/parseFloat(getComputedStyle(node).lineHeight))),2,'Headline should occupy two lines at '+width);
      const heroCopy=await page.locator('.hero-copy').boundingBox();
      const heroArt=await page.locator('.vision-visual').boundingBox();
      const studies=await vision.locator('.study').evaluateAll(nodes=>nodes.map(node=>{
        const label=node.querySelector('.study-label');
        const image=node.querySelector('.study-image').getBoundingClientRect();
        return {box:node.getBoundingClientRect().toJSON(),height:image.height,overflow:label.scrollWidth-label.clientWidth};
      }));
      for(const [index,{box,height,overflow}] of studies.entries()){
        assert(height>=100 && overflow<=1,'Missing image or clipped label at '+width);
        if(index%2)assert(studies[index-1].box.right<box.left,'Featured figures overlap at '+width);
        if(index>=2)assert(studies[index-2].box.bottom<box.top,'Featured captions overlap at '+width);
      }
      if(width>=940)assert(heroArt.x>=heroCopy.x+heroCopy.width,'Hero artwork should sit beside the introduction on desktop');
      else assert(heroArt.y>=heroCopy.y+heroCopy.height,'Hero artwork should follow the introduction on smaller screens');
      const columns=await page.locator('.pub-grid').evaluate((node)=>getComputedStyle(node).gridTemplateColumns.split(' ').length);
      assert.equal(columns,width>=780 ? 2 : 1,'Incorrect publication column count at '+width+'px');
      for(const card of await page.locator('[data-paper]').all()){
        const thumbnail=await card.locator('.pub-figure').boundingBox();
        const content=await card.locator('.pub-tags').boundingBox();
        assert(thumbnail.width<=84 && Math.abs(thumbnail.width-thumbnail.height)<1,'Thumbnail should be a small square');
        if (width<=610) {
          const authors=await card.locator('.authors').boundingBox();
          assert(Math.abs(authors.x-thumbnail.x)<1 && authors.width>content.width,'Author lists should use the full mobile card width');
        }
        assert(content.x>=thumbnail.x+thumbnail.width,'Publication text should sit beside its thumbnail');
        assert(Math.abs(content.y-thumbnail.y)<1,'Thumbnail should align with the top of the publication details');
      }
      layouts++;
    }
  }
  await page.setViewportSize({width:1440,height:1000});
  await page.goto(hosted.url+archive);
  await ready();
  for(const paper of papers){
    const card=page.locator('[data-paper][data-id="'+paper.id+'"]');
    assert.equal(await card.locator('.venue').textContent(),[paper.venue,paper.year,paper.track].filter(Boolean).join(' '));
    assert.equal(await card.locator('.authors').textContent(),paper.authors.join(', '));
    assert.equal(await card.locator('code').textContent(),citation(paper));
    assert.equal(await card.locator('a[download]').getAttribute('href'),'assets/papers/'+paper.id+'.bib');
    if(paper.imageKind!=='document')assert.equal(await card.locator('[data-figure]').getAttribute('data-figure'),figurePath(paper));
    const pdf=card.getByRole('link',{name:/^(arXiv )?PDF\b/});
    assert.equal(await pdf.count(),paper.pdf ? 1 : 0,'Unexpected PDF link for '+paper.id);
    if(paper.pdf)assert.equal(await pdf.getAttribute('href'),paper.pdf);
    const project=card.getByRole('link',{name:/^Project/});
    assert.equal(await project.count(),paper.project ? 1 : 0,'Unexpected Project resource for '+paper.id);
    if(paper.project)assert.equal(await project.getAttribute('href'),paper.project);
    if(paper.imageKind==='document'){
      assert.equal(await card.locator('[data-figure]').count(),0,'Document thumbnails should not pretend to be original research figures');
      assert.equal(await card.locator('.pub-document').getAttribute('href'),paper.paper);
    }
    assert.equal(await card.locator('h3>a').getAttribute('href'),paper.project || paper.paper,'Title should open an existing project or the paper itself');
  }
  const bib=page.locator('.citation').first();
  await bib.locator('summary').click();
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copied=value;}}}));
  await bib.locator('[data-copy]').click();
  assert.equal(await page.evaluate(()=>window.copied),citation(papers[0]));
  const downloaded=await Promise.all([page.waitForEvent('download'),bib.locator('a[download]').click()]);
  assert.equal(await readFile(await downloaded[0].path(),'utf8'),citation(papers[0]));
  const survey=page.locator('[data-id="vad-survey"]');
  assert.equal(await survey.locator('.pub-links>a').count(),1,'The survey should only list its available Paper resource');
  assert.equal(await survey.getByRole('link',{name:/^Paper/}).getAttribute('href'),papers.find((paper)=>paper.id==='vad-survey').paper);
  assert.equal((await fetch(hosted.url+'projects/vad-survey.html')).status,404,'The old automatic survey page is still served');
  await survey.screenshot({path:resolve(directory,'survey-card.png')});
  await page.setViewportSize({width:390,height:844});
  await page.goto(hosted.url);
  await screenshot('home-mobile');
  await screenshot('hero-mobile',false);
  await page.locator('#about').screenshot({path:resolve(directory,'hero-section-mobile.png'),style:'.site-header,.skip-link{visibility:hidden!important}'});
  await page.locator('#research').screenshot({path:resolve(directory,'research-mobile.png')});
  await page.locator('#publications').screenshot({path:resolve(directory,'publications-mobile.png'),style:'.site-header,.skip-link{visibility:hidden!important}'});
  const fields=page.locator('.field-toggle');
  await fields.nth(2).click();
  assert.equal(await page.locator('#panel-radiology').isVisible(),true);
  await fields.nth(2).click();
  assert.equal(await page.locator('.field-panel:visible').count(),0);
  await page.locator('.menu-toggle').click();
  assert.equal(await page.locator('.menu-toggle').getAttribute('aria-expanded'),'true');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.menu-toggle').getAttribute('aria-expanded'),'false');
  await page.locator('.menu-toggle').click();
  await page.locator('#main-nav').getByRole('link',{name:'People',exact:true}).click();
  assert.equal(await page.locator('.menu-toggle').getAttribute('aria-expanded'),'false');
  assert.equal(page.url(),hosted.url,'Mobile section navigation should keep the homepage URL');
  await page.waitForFunction(()=>Math.abs(document.querySelector('#people').getBoundingClientRect().top-parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop))<2);
  await page.locator('#people').screenshot({path:resolve(directory,'people-mobile.png'),style:'.site-header,.skip-link{visibility:hidden!important}'});
  await page.locator('.menu-toggle').click();
  await publicationsLink.click();
  await checkArchive(hosted.url);
  assert.equal(await page.locator('.menu-toggle').getAttribute('aria-expanded'),'false');
  await page.reload();
  await checkArchive(hosted.url);
  await page.setViewportSize({width:1000,height:900});
  await page.locator('#main-nav [data-section="people"]').click();
  await page.locator('#people').waitFor();
  assert.equal(page.url(),hosted.url);
  await page.setViewportSize({width:390,height:844});
  await page.goto(nested.url);
  await ready();
  assert.equal(await page.locator('[data-paper]').count(),featured.length);
  await page.getByRole('link',{name:'View all publications'}).click();
  await checkArchive(nested.url);
  await ready();
  assert.equal(await page.locator('[data-paper]').count(),papers.length);
  await page.locator('.brand').click();
  assert.equal(page.url(),nested.url,'Home link should preserve the hosting directory');
  await ready();
  await page.goto(nested.url+archive);
  assert.equal(await page.locator('[data-id="vad-survey"]').getByRole('link',{name:/^Project/}).count(),0);
  assert.equal(await page.locator('[data-id="dera"]').getByRole('link',{name:/^Project/}).getAttribute('href'),papers.find((paper)=>paper.id==='dera').project);
  const reduced=await browser.newContext({reducedMotion:'reduce'});
  const stillPage=await reduced.newPage();
  async function checkHomeSection(root,id){
    await stillPage.waitForURL(root);
    const section=stillPage.locator('#'+id);
    const {y}=await section.boundingBox();
    const {height}=await stillPage.locator('.site-header').boundingBox();
    assert(y>=height-1 && y<stillPage.viewportSize().height,'Section is not visible below the header: '+id);
  }
  await stillPage.goto(hosted.url+'index.html#people');
  await checkHomeSection(hosted.url,'people');
  await stillPage.locator('.brand-logo').click();
  await checkHomeSection(hosted.url,'about');
  const historyLength=await stillPage.evaluate(()=>history.length);
  await stillPage.getByRole('link',{name:'Meet the team'}).click();
  await checkHomeSection(hosted.url,'people');
  for(const id of ['research','people','resources','contact','about']){
    await stillPage.locator('#main-nav [data-section="'+id+'"]').click();
    await checkHomeSection(hosted.url,id);
  }
  assert.equal(await stillPage.evaluate(()=>history.length),historyLength,'Section clicks should not add browser history entries');
  await stillPage.goto(nested.url+archive);
  await stillPage.locator('#main-nav [data-section="people"]').click();
  await checkHomeSection(nested.url,'people');
  await stillPage.locator('.footer-brand').click();
  await checkHomeSection(nested.url,'about');
  await stillPage.goto(hosted.url);
  assert.equal(await stillPage.getByRole('button',{name:/play animation|pause animation/i}).count(),0);
  assert.equal(await stillPage.locator('.ambient-crystal').first().evaluate((node)=>getComputedStyle(node).animationName),'none','Reduced motion was not respected');
  assert.equal(await stillPage.locator('.vision-scan').evaluate((node)=>getComputedStyle(node).animationName),'none','Hero scan should respect reduced motion');

  const stillVision=stillPage.locator('.vision-visual');
  const stillBounds=await stillVision.boundingBox();
  await stillPage.mouse.move(stillBounds.x+stillBounds.width*.8,stillBounds.y+stillBounds.height*.3);
  assert.equal(await stillVision.evaluate((node)=>node.style.getPropertyValue('--vision-tilt-y')),'','Pointer tilt should respect reduced motion');
  for(const {paper} of featuredFigures){
    const fragment='#paper-'+paper;
    await stillVision.locator('a[href="publications.html'+fragment+'"]').click();
    assert.equal(new URL(stillPage.url()).hash,fragment);
    const target=stillPage.locator('.pub-card:target');
    assert.equal(await target.getAttribute('data-id'),paper);
    const top=(await target.boundingBox()).y;
    assert(top>=(await stillPage.locator('.site-header').boundingBox()).height && top<stillPage.viewportSize().height,'Paper obscured after following '+fragment);
    await stillPage.goto(hosted.url);
  }
  for(const selector of ['.person-card','.alumni-chip']){
    const item=stillPage.locator(selector).first();
    if(!await item.count())continue;
    await item.hover();
    assert(await item.evaluate(el=>getComputedStyle(el).transform==='none' && !el.style.getPropertyValue('--glow-x')),'Profiles should stay still with reduced motion');
  }
  await stillPage.emulateMedia({reducedMotion:'no-preference'});
  assert.equal(await stillPage.locator('.ambient-crystal').first().evaluate((node)=>getComputedStyle(node).animationName),'ambient-drift','Background did not follow the device motion setting');
  assert.equal(await stillPage.locator('.vision-scan').evaluate((node)=>getComputedStyle(node).animationName),'vision-scan','Hero did not follow the device motion setting');
  const noJS=await browser.newContext({javaScriptEnabled:false,viewport:{width:1440,height:1000}});
  const staticPage=await noJS.newPage();
  await staticPage.goto(hosted.url);
  assert.equal(await staticPage.locator('.field-panel:visible').count(),expectedFields.length,'Static research descriptions are missing');
  assert.equal(await staticPage.locator('[data-paper]:visible').count(),featured.length,'Static HTML content is missing');
  assert.equal(await staticPage.locator('[data-person]:visible').count(),people.length);
  assert.equal(await staticPage.locator('.study:visible img').count(),featuredFigures.length);
  await staticPage.locator('.study').first().press('Enter');
  assert.equal(await staticPage.locator('.pub-card:target').getAttribute('data-id'),featuredFigures[0].paper);
  assert.equal(await staticPage.locator('[data-paper]:visible').count(),papers.length);
  await staticPage.locator('summary').first().click();
  assert(await staticPage.locator('details[open] code').isVisible());
  assert.equal(await staticPage.locator('#publications input, #publications select, [data-area-filter]').count(),0);
  await staticPage.setViewportSize({width:390,height:844});
  assert(await staticPage.locator('#main-nav').isVisible(),'Mobile navigation needs a no-JavaScript fallback');
  assert(await staticPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[],'JavaScript or console errors');
  assert.deepEqual(failures,[],'Failed HTTP requests');
  const report={passed:true,responsiveLayouts:layouts,widths,projectLinks:papers.filter((paper)=>paper.project).length,publications:papers.length,profiles:people.length,checks:['responsive headline','featured figure sources, labels and paper links','keyboard navigation to the paper without JavaScript','research controls and static fallback','only supplied profile details','canonical profile names and supplied roles','one card per publication','document thumbnails open the original paper','one unified team grid','compact alumni section','compact thumbnails beside publication details','six selected papers and chronological single-column archive','expandable BibTeX, clipboard and citation download','responsive publication columns','uniform author styling','all images decoded','font loaded','skip link','mobile navigation and Escape','all papers visible with year separators and no public filters','old filter URLs show all papers','research-to-publications navigation','figure dialog and focus restoration','only existing project links','titles open existing project or paper','survey lists only the Paper resource','automatic survey page no longer served','automatic non-interactive page-wide background','background persists beyond About','no play or pause controls','device reduced motion','static content without JavaScript','nested repository-path assets and navigation'],browserErrors:errors,httpFailures:failures};
  await writeFile(resolve(directory,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log('PASS: '+layouts+' responsive layouts (320–1920px), '+papers.length+' publication cards with only available resource links, six homepage selections and chronological archive, BibTeX citations, no automatic project pages or public filters, figure zoom/focus, mobile navigation, automatic page-wide background, reduced motion, static HTML, and nested-path compatibility. No browser errors or failed requests. Review screenshots are in .qa/.');
}finally{
  await browser.close();
  await Promise.all([hosted.server,nested.server].map((server)=>new Promise((resolve)=>server.close(resolve))));
}
