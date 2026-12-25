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
// Keep incoming links to papers that have moved off the homepage working.
function followPaperLink(){
  if(location.hash.startsWith('#paper-') && document.querySelector('.hero') && !document.getElementById(location.hash.slice(1))){
    location.replace('publications.html'+location.hash);
  }
}
followPaperLink();
addEventListener('hashchange',followPaperLink);
for(const button of document.querySelectorAll('[data-copy]')){
  if(!navigator.clipboard)continue;
  button.hidden=false;
  button.addEventListener('click',async()=>{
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
}
const sections = [...document.querySelectorAll('main>section[id]')];
let scrollFrame = 0;
function updateNavigation() {
  scrollFrame = 0;
  header?.classList.toggle('scrolled',scrollY>10);
  if (!sections.length) return;
  const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  const current = atEnd ? sections.at(-1) : sections.filter((section)=>section.getBoundingClientRect().top<=125).at(-1) || sections[0];
  for (const link of nav.querySelectorAll('a')) {
    if (link.dataset.section===current.id) link.setAttribute('aria-current','location');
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
    document.getElementById(button.getAttribute('aria-controls')).hidden = !active;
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
  for (const link of document.querySelectorAll('[data-figure]')) {
    link.addEventListener('click',(event)=>{
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const image = dialog.querySelector('.dialog-image');
      image.src = link.dataset.figure;
      image.alt = link.dataset.caption;
      dialog.querySelector('#figure-caption').textContent = link.dataset.caption;
      dialog.showModal();
      document.body.classList.add('dialog-open');
    });
  }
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
