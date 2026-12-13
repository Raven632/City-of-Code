(() => {
  const sidebar = document.getElementById('sidebar');
  const mobileMenu = document.getElementById('mobileMenu');
  const links = [...document.querySelectorAll('.nav-link')];
  const sections = [...document.querySelectorAll('.page-section')];
  const currentSection = document.getElementById('currentSection');

  mobileMenu.addEventListener('click', () => sidebar.classList.toggle('open'));
  links.forEach(link => link.addEventListener('click', () => sidebar.classList.remove('open')));

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const id = entry.target.id;
      links.forEach(link => {
        const active = link.getAttribute('href') === `#${id}`;
        link.classList.toggle('active', active);
      });
      const activeLink = links.find(link => link.getAttribute('href') === `#${id}`);
      currentSection.textContent = activeLink ? activeLink.textContent.trim() : 'Overview';
    });
  }, { rootMargin: '-25% 0px -65% 0px', threshold: 0 });

  sections.forEach(section => observer.observe(section));

  document.addEventListener('click', event => {
    if (window.innerWidth <= 760 && sidebar.classList.contains('open') &&
        !sidebar.contains(event.target) && !mobileMenu.contains(event.target)) {
      sidebar.classList.remove('open');
    }
  });
})();