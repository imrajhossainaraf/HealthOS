"use client";

import { createContext, useContext, useMemo, useState } from "react";
import { KEYS, useLocalState } from "@/lib/storage";
import { useAuth } from "@/lib/auth";

const ActiveMemberContext = createContext(null);

/**
 * Tracks which Care Circle member is currently selected in the sidebar/topbar
 * switcher ("self" or a family member id). Derived cleanly without effects.
 */
export function ActiveMemberProvider({ children }) {
  const [profile] = useLocalState(KEYS.profile, {});
  const [family] = useLocalState(KEYS.family, []);
  const { user } = useAuth();
  const [selectedId, setSelectedId] = useState("self");

  const members = useMemo(() => {
    const selfMember = {
      id: "self",
      isSelf: true,
      name: profile?.name || user?.name || "Myself",
      relation: "Primary account",
      bloodGroup: profile?.bloodGroup || "",
      photoDataUrl: profile?.photoDataUrl || "",
      profile: profile || {},
    };
    const familyList = (Array.isArray(family) ? family : []).map((m) => ({
      id: m.id,
      isSelf: false,
      name: m.name || "Family member",
      relation: m.relation || "Family",
      bloodGroup: m.bloodGroup || "",
      photoDataUrl: m.photoDataUrl || "",
      profile: m,
    }));
    return [selfMember, ...familyList];
  }, [profile, family, user?.name]);

  const activeMember = useMemo(
    () => members.find((m) => m.id === selectedId) || members[0],
    [members, selectedId]
  );

  const value = useMemo(
    () => ({
      members,
      activeMember,
      activeMemberId: activeMember.id,
      setActiveMemberId: setSelectedId,
    }),
    [members, activeMember]
  );

  return (
    <ActiveMemberContext.Provider value={value}>
      {children}
    </ActiveMemberContext.Provider>
  );
}

export function useActiveMember() {
  const ctx = useContext(ActiveMemberContext);
  if (!ctx) throw new Error("useActiveMember must be used within ActiveMemberProvider");
  return ctx;
}
