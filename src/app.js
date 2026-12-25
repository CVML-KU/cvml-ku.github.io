document.body.classList.remove('no-js');
const header = document.querySelector('.site-header');
const toggle = document.querySelector('.menu-toggle');
const nav = document.querySelector('.main-nav');
function closeMenu() {
  toggle?.setAttribute('aria-expanded','false');
  if (toggle) toggle.querySelector('.sr-only').textContent = 'Open navigation';
  nav?.classList.remove('open');
}
toggle?.addEventListener('click',()=>{
  const open = toggle.getAttribute('aria-expanded') !== 'true';
  toggle.setAttribute('aria-expanded',String(open));
  toggle.querySelector('.sr-only').textContent = open ? 'Close navigation' : 'Open navigation';
  nav.classList.toggle('open',open);
});
nav?.addEventListener('click',(event)=>{ if (event.target.closest('a')) closeMenu(); });
addEventListener('keydown',(event)=>{
  if (event.key === 'Escape' && toggle?.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    toggle.focus();
  }
});
document.addEventListener('click',(event)=>{ if (!header?.contains(event.target)) closeMenu(); });
header?.addEventListener('focusout',(event)=>{
  if (event.relatedTarget && !header.contains(event.relatedTarget)) closeMenu();
});
matchMedia('(min-width:861px)').addEventListener('change',closeMenu);
const main = document.getElementById('main');
const sections = [...document.querySelectorAll('main>section[id]')];
const archiveOpen = () => main.firstElementChild?.classList.contains('archive');

// The archive stays available as a standalone page for shared links and no-JS visits.
if (sections.length) {
  const home = document.createDocumentFragment();
  const archiveUrl = nav.querySelector('[data-section="publications"]').href;
  let archive;
  let pending;

  function scrollToSection(target,behavior='auto') {
    target.tabIndex = -1;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'start',behavior});
  }
  function showHome(push=false) {
    pending?.abort();
    if (!archiveOpen()) return;
    if (push) history.pushState({view:'home'},'','./'+location.search);
    main.replaceChildren(home);
    updateNavigation();
  }
  async function showArchive(restore=false) {
    if (archiveOpen()) {
      if (!restore) scrollToSection(main);
      return;
    }
    if (pending) return;
    const restoringPage = restore && !archive;
    if (!archive) {
      const request = new AbortController();
      pending = request;
      if (restoringPage) main.style.visibility = 'hidden';
      main.setAttribute('aria-busy','true');
      try {
        const response = await fetch(archiveUrl,{signal:request.signal});
        if (!response.ok) throw new Error('Archive unavailable');
        const doc = new DOMParser().parseFromString(await response.text(),'text/html');
        if (request.signal.aborted) return;
        archive = doc.querySelector('main > .archive');
        if (!archive) throw new Error('Missing publication archive');
        enableCitations(archive);
      } catch {
        if (!request.signal.aborted) location.assign(archiveUrl);
        return;
      } finally {
        pending = null;
        main.removeAttribute('aria-busy');
        main.style.removeProperty('visibility');
      }
    }
    if (!restore) history.pushState({view:'publications'},'','./'+location.search);
    home.append(...main.childNodes);
    main.append(archive);
    if (restoringPage) scrollTo({top:history.state?.scrollY ?? 0,behavior:'instant'});
    else if (!restore) scrollToSection(main,'instant');
    updateNavigation();
  }
  function selectHomeSection(id,behavior) {
    const target = home.getElementById(id) || document.getElementById(id);
    if (!target?.matches('body, main, section')) return false;
    if (archiveOpen() && target!==main && id!=='top') {
      showHome(true);
      behavior = 'instant';
    }
    scrollToSection(target,behavior);
    return true;
  }
  function openHomeLink() {
    if (location.hash.startsWith('#paper-')) {
      if (!document.getElementById(location.hash.slice(1))) location.replace(archiveUrl+location.hash);
      return;
    }
    const section = location.hash && selectHomeSection(location.hash.slice(1),'instant');
    if (section || location.pathname.endsWith('/index.html')) {
      history.replaceState(history.state,'','./'+location.search+(section ? '' : location.hash));
    }
  }
  addEventListener('popstate',()=>{
    closeMenu();
    if (history.state?.view==='publications') showArchive(true);
    else showHome();
  });
  // After a reload the browser may restore scrolling before the long archive arrives.
  addEventListener('scrollend',()=>{
    if (archiveOpen() && history.state?.view==='publications') {
      history.replaceState({...history.state,scrollY},'');
    }
  });
  if (history.state?.view==='publications') showArchive(true);
  addEventListener('load',openHomeLink,{once:true});
  addEventListener('hashchange',openHomeLink);
  document.addEventListener('click',event=>{
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a');
    if (!link || link.target || link.hasAttribute('download')) return;
    if (link.href===archiveUrl) {
      event.preventDefault();
      closeMenu();
      showArchive();
      return;
    }
    if (!link.matches('.brand, .footer-brand, [href^="#"]')) return;
    pending?.abort();
    if (!selectHomeSection(link.hash.slice(1) || 'about','auto')) return;
    event.preventDefault();
    closeMenu();
    if (location.hash || location.pathname.endsWith('/index.html')) history.replaceState(history.state,'','./'+location.search);
  });
}

function enableCitations(container){
  if (!navigator.clipboard) return;
  for (const button of container.querySelectorAll('[data-copy]')) button.hidden=false;
}
enableCitations(main);
main.addEventListener('click',async event=>{
  const button=event.target.closest('[data-copy]');
  if (!button) return;
  const code=button.closest('.bib-body').querySelector('code');
  try{
    await navigator.clipboard.writeText(code.textContent);
    button.textContent='Copied';
  }catch{
    const range=document.createRange();
    range.selectNodeContents(code);
    const selection=getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    button.textContent='Selected for copying';
  }
  setTimeout(()=>button.textContent='Copy BibTeX',2200);
});
let scrollFrame = 0;
function updateNavigation() {
  scrollFrame = 0;
  header?.classList.toggle('scrolled',scrollY>10);
  if (!sections.length) return;
  const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  const current = archiveOpen() ? main.firstElementChild :
    atEnd ? sections.at(-1) : sections.filter((section)=>section.getBoundingClientRect().top<=125).at(-1) || sections[0];
  for (const link of nav.querySelectorAll('a')) {
    if (link.dataset.section===current.id) link.setAttribute('aria-current',archiveOpen() ? 'page' : 'location');
    else link.removeAttribute('aria-current');
  }
}
function queueNavigation() {
  if (!scrollFrame) scrollFrame = requestAnimationFrame(updateNavigation);
}
addEventListener('scroll',queueNavigation,{passive:true});
addEventListener('resize',queueNavigation);
updateNavigation();

// All field descriptions are part of the static page. Enhance them in place.
const fieldButtons = [...document.querySelectorAll('.field-toggle')];
const compactFields = matchMedia('(max-width:760px)');
function showField(selected) {
  for (const button of fieldButtons) {
    const active = button === selected;
    button.setAttribute('aria-expanded',String(active));
    if (active && !compactFields.matches) button.setAttribute('aria-disabled','true');
    else button.removeAttribute('aria-disabled');
    button.getRootNode().getElementById(button.getAttribute('aria-controls')).hidden = !active;
  }
}
for (const [index,button] of fieldButtons.entries()) {
  button.hidden = false;
  button.addEventListener('click',()=>{
    if (button.getAttribute('aria-disabled')==='true') return;
    const close = compactFields.matches && button.getAttribute('aria-expanded') === 'true';
    showField(close ? null : button);
    if (compactFields.matches && button.getBoundingClientRect().top < header.offsetHeight) {
      button.scrollIntoView({block:'start',behavior:'instant'});
    }
  });
  button.addEventListener('keydown',(event)=>{
    const last = fieldButtons.length - 1;
    const target = {ArrowUp:index===0 ? last : index-1, ArrowDown:index===last ? 0 : index+1, Home:0, End:last}[event.key];
    if (typeof target !== 'number') return;
    event.preventDefault();
    fieldButtons[target].focus();
    if (!compactFields.matches) showField(fieldButtons[target]);
  });
}
showField(fieldButtons[0]);
compactFields.addEventListener('change',()=>{
  showField(fieldButtons.find(button=>button.getAttribute('aria-expanded')==='true') || fieldButtons[0]);
});

const dialog = document.querySelector('.figure-dialog');
if (typeof dialog?.showModal === 'function') {
  main.addEventListener('click',(event)=>{
    const link = event.target.closest('[data-figure]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const image = dialog.querySelector('.dialog-image');
    image.src = link.dataset.figure;
    image.alt = link.dataset.caption;
    dialog.querySelector('#figure-caption').textContent = link.dataset.caption;
    dialog.showModal();
    document.body.classList.add('dialog-open');
  });
  dialog.querySelector('.dialog-close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>document.body.classList.remove('dialog-open'));
  dialog.addEventListener('click',(event)=>{
    const rect = dialog.getBoundingClientRect();
    if (event.target===dialog && (event.clientX<rect.left || event.clientX>rect.right || event.clientY<rect.top || event.clientY>rect.bottom)) dialog.close();
  });
}

const background = document.querySelector('.page-background');
if (background) {
  const updateVisibility = () => background.classList.toggle('is-inactive',document.hidden);
  document.addEventListener('visibilitychange',updateVisibility);
  updateVisibility();
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
for (const card of document.querySelectorAll('.person-card')) {
  card.addEventListener('pointermove',(event)=>{
    if (reducedMotion.matches || !finePointer.matches || event.pointerType==='touch') return;
    const bounds = card.getBoundingClientRect();
    card.style.setProperty('--glow-x',Math.round(event.clientX-bounds.left)+'px');
    card.style.setProperty('--glow-y',Math.round(event.clientY-bounds.top)+'px');
  });
}

const vision = document.querySelector('.vision-visual');
if (vision) {
  let inView = true;
  const resetTilt = () => {
    vision.style.removeProperty('--vision-tilt-x');
    vision.style.removeProperty('--vision-tilt-y');
  };
  vision.addEventListener('pointermove',(event)=>{
    if (reducedMotion.matches || !finePointer.matches || event.pointerType==='touch') return;
    const bounds = vision.getBoundingClientRect();
    const x = (event.clientX-bounds.left)/bounds.width-.5;
    const y = (event.clientY-bounds.top)/bounds.height-.5;
    vision.style.setProperty('--vision-tilt-x',(-y*3).toFixed(2)+'deg');
    vision.style.setProperty('--vision-tilt-y',(x*3).toFixed(2)+'deg');
  });
  vision.addEventListener('pointerleave',resetTilt);
  reducedMotion.addEventListener('change',resetTilt);
  finePointer.addEventListener('change',resetTilt);
  const updateVisionVisibility = () => {
    vision.classList.toggle('is-resting',document.hidden || !inView);
    if (!inView || document.hidden) resetTilt();
  };
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry])=>{
      inView = entry.isIntersecting;
      updateVisionVisibility();
    },{rootMargin:'60px'});
    observer.observe(vision);
  }
  document.addEventListener('visibilitychange',updateVisionVisibility);
  updateVisionVisibility();
}
