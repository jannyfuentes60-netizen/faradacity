# Faradacity

Faradacity is an independent project exploring a modern browser-based audio editor.

## Current status

- [x] Professional responsive landing page
- [x] Subtle animated Canvas particle background
- [x] Reduced-motion support
- [x] Dark charcoal and purple visual identity
- [x] Responsive studio entry placeholder
- [ ] Audacity core integration through WebAssembly
- [ ] Browser audio I/O adaptation
- [ ] Editing, effects, project saving and export validation

**Important:** the studio page is currently a placeholder. The original Audacity engine has not yet been ported or integrated.

## Structure

- `index.html`, `styles.css`, `script.js`: public landing page
- `studio/index.html`: temporary studio entry page
- `audacity-core/`: planned location for the upstream engine and integration work

## Deployment

The site is static and can be deployed with GitHub Pages or another static hosting provider. The repository root is the site directory.

## Open-source notices

The planned audio engine integration is based on Audacity. Before distributing a modified or compiled version, include the applicable GPL license texts, copyright notices, source-code offer/access, and notices for all bundled dependencies. The landing page itself is a separate project component.
