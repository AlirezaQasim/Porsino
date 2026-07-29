import React, { useMemo, useState } from 'react';
import { Link } from '../../lib/router';
import { Code2, Folders, LayoutDashboard, Library, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const projectStructures = {
  react: {
    name: 'React Application',
    type: 'Modern Frontend',
    description: 'A component-first Vite React app with routing, reusable UI primitives, and glass surfaces.',
    folders: [
      ['src/components', 'Shared UI and layout pieces'],
      ['src/pages', 'Route-level screens'],
      ['src/context', 'Theme, language, and auth state'],
      ['src/lib', 'Small utility helpers'],
    ],
  },
  node: {
    name: 'Node API',
    type: 'Express Backend',
    description: 'A service layer for authentication, routes, Prisma data access, and middleware.',
    folders: [
      ['Backend/controllers', 'Request handlers'],
      ['Backend/routes', 'API route modules'],
      ['Backend/middleware', 'Auth and request middleware'],
      ['Backend/prisma', 'Schema and migrations'],
    ],
  },
};

function Main() {
  const { t } = useTranslation();
  const [selectedKey, setSelectedKey] = useState('react');
  const selectedProject = useMemo(() => projectStructures[selectedKey], [selectedKey]);

  return (
    <main className="app-shell py-8">
      <section className="page-grid">
        <nav className="glass-panel mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg p-3">
          <Link className="glass-button subtle !w-auto" to="/">
            {t('select_language')}
          </Link>
          <div className="flex flex-wrap gap-2">
            <Link className="glass-button !w-auto" to="/login">{t('submitLogin')}</Link>
            <Link className="glass-button primary !w-auto" to="/signup">{t('submitSignup')}</Link>
          </div>
        </nav>

        <header className="grid gap-6 py-8 lg:grid-cols-[1fr_360px] lg:items-end">
          <div>
            <p className="eyebrow">{t('main_eyebrow')}</p>
            <h1 className="text-balance mt-3 text-5xl font-black leading-tight max-sm:text-4xl">{t('main_title')}</h1>
            <p className="muted mt-4 max-w-2xl text-lg leading-8">{t('main_subtitle')}</p>
          </div>
          <div className="glass-panel rounded-lg p-4">
            <div className="flex items-center gap-3">
              <ShieldCheck className="text-[var(--primary)]" />
              <div>
                <strong>{t('modern_stack')}</strong>
                <p className="muted text-sm">{t('modern_stack_text')}</p>
              </div>
            </div>
          </div>
        </header>

        <section className="grid gap-6 lg:grid-cols-[280px_1fr]">
          <aside className="glass-panel rounded-lg p-4">
            <p className="eyebrow">{t('project_types')}</p>
            <div className="mt-4 grid gap-2">
              {Object.entries(projectStructures).map(([key, project]) => (
                <button
                  className={`glass-button justify-start ${selectedKey === key ? 'primary' : ''}`}
                  key={key}
                  onClick={() => setSelectedKey(key)}
                  type="button"
                >
                  <Code2 size={18} />
                  {project.name}
                </button>
              ))}
            </div>
          </aside>

          <article className="glass-panel-strong rounded-lg p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="eyebrow">{selectedProject.type}</p>
                <h2 className="mt-2 text-3xl font-extrabold">{selectedProject.name}</h2>
                <p className="muted mt-3 max-w-2xl leading-7">{selectedProject.description}</p>
              </div>
              <Link className="glass-button primary !w-auto" to="/dashboard">
                <LayoutDashboard size={18} />
                {t('open_dashboard')}
              </Link>
            </div>

            <div className="mt-8 grid gap-3 md:grid-cols-2">
              {selectedProject.folders.map(([folder, detail]) => (
                <div className="glass-panel rounded-lg p-4" key={folder}>
                  <div className="flex items-center gap-3">
                    <Folders className="text-[var(--accent)]" size={20} />
                    <h3 className="font-bold">{folder}</h3>
                  </div>
                  <p className="muted mt-2 text-sm leading-6">{detail}</p>
                </div>
              ))}
            </div>

            <div className="mt-8 grid gap-3 sm:grid-cols-3">
              {[
                [t('routes'), '7'],
                [t('ui_surfaces'), '5'],
                [t('glass_ready'), t('yes')],
              ].map(([label, value]) => (
                <div className="glass-panel rounded-lg p-4 text-center" key={label}>
                  <Library className="mx-auto text-[var(--primary)]" size={22} />
                  <strong className="mt-2 block text-2xl">{value}</strong>
                  <span className="muted text-sm">{label}</span>
                </div>
              ))}
            </div>
          </article>
        </section>
      </section>
    </main>
  );
}

export default Main;
