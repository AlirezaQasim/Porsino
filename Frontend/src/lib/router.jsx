import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

const RouterContext = createContext(null);

const normalizePath = (path) => {
  if (!path) return '/';
  if (path.startsWith('http')) return path;
  return path.startsWith('/') ? path : `/${path}`;
};

const readCurrentLocation = () => {
  if (typeof window === 'undefined') return '/';
  return `${window.location.pathname || '/'}${window.location.search || ''}`;
};

const splitLocation = (raw) => {
  const idx = raw.indexOf('?');
  if (idx === -1) return { pathname: raw || '/', search: '' };
  return { pathname: raw.slice(0, idx) || '/', search: raw.slice(idx) };
};

export function RouterProvider({ children }) {
  const [location, setLocation] = useState(readCurrentLocation);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handlePopState = () => setLocation(readCurrentLocation());
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const value = useMemo(() => {
    const navigate = (nextPath) => {
      const normalized = normalizePath(nextPath);
      if (typeof window !== 'undefined') window.history.pushState({}, '', normalized);
      setLocation(normalized);
    };

    return { location, navigate };
  }, [location]);

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useLocation() {
  const context = useContext(RouterContext);
  return splitLocation(context?.location || '/');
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
