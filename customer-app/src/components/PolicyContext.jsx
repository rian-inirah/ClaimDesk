import { createContext, useCallback, useContext, useMemo, useState } from "react";

// Lightweight context that keeps the verified policy visible in the header
// across wizard steps. Cleared on home navigation or explicit dismiss.
const PolicyContext = createContext(null);

export function PolicyProvider({ children }) {
  const [policy, setPolicy] = useState(null);

  const setVerified = useCallback((p) => setPolicy(p), []);
  const clear = useCallback(() => setPolicy(null), []);

  const value = useMemo(
    () => ({ policy, setVerified, clear }),
    [policy, setVerified, clear],
  );

  return <PolicyContext.Provider value={value}>{children}</PolicyContext.Provider>;
}

export function useVerifiedPolicy() {
  return useContext(PolicyContext);
}
