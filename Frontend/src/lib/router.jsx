import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

const RouterContext = createContext(null);

const normalizePath = (path) => {
  if (!path) return '/';
  if (path.startsWith('http')) return path;
  return path.startsWith('/') ? path : `/${path}`;
};

export function RouterProvider({ children }) {
  const [path, setPath] = useState(() => {
    return typeof window !== 'undefined' ? window.location.pathname || '/' : '/';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handlePopState = () => setPath(window.location.pathname || '/');
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const value = useMemo(() => {
    const navigate = (nextPath) => {
      const normalized = normalizePath(nextPath);
      if (typeof window !== 'undefined') window.history.pushState({}, '', normalized);
      setPath(normalized);
    };

    return { path, navigate };
  }, [path]);

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useLocation() {
  const context = useContext(RouterContext);
  return { pathname: context?.path || '/' };
}

export function useNavigate() {
  const context = useContext(RouterContext);
  return context?.navigate || (() => {});
}

export function Link({ to, children, onClick, ...props }) {
  const navigate = useNavigate();

  const handleClick = (event) => {
    onClick?.(event);
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to);
  };

  return (
    <a href={normalizePath(to)} onClick={handleClick} {...props}>
      {children}
    </a>
  );
}
