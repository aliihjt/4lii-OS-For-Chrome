// The welcome tour, opened once when the extension is installed (and from the panel when the helper is missing: #helper).
const steps = [...document.querySelectorAll('section.step')];
const dots = document.querySelector('.dots');
let at = Math.max(0, steps.findIndex(s => `#${s.id}` === location.hash));

function show() {
    const visible = steps.filter(s => !s.hidden);
    at = Math.min(at, visible.length - 1);
    steps.forEach(s => s.classList.toggle('shown', s === visible[at]));
    dots.replaceChildren(...visible.map((_, i) => Object.assign(document.createElement('span'), {className: i === at ? 'on' : ''})));
    document.getElementById('back').hidden = at === 0;
    document.getElementById('next').textContent = at === 0 ? 'Start' : at === visible.length - 1 ? 'Done' : 'Next';
}

document.getElementById('back').onclick = () => {
    at--;
    show();
};
document.getElementById('next').onclick = () => {
    if (at === steps.filter(s => !s.hidden).length - 1) window.close();
    else {
        at++;
        show();
    }
};
helperPart().then(show);
settingsPart();
show();
