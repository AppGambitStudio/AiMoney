import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost, apiPut } from "./client";
import type { InvestorProfile, AssetClass } from "@aimoney/shared";

interface InvestorRecord {
  id: string;
  name: string;
  email?: string;
  profileConfig: InvestorProfile;
  createdAt: string;
  updatedAt: string;
}

interface AllocationRecord {
  id: string;
  investorId: string;
  assetClass: AssetClass;
  subCategory?: string;
  targetPct: number;
  criticalDriftPct: number;
}

export function useInvestor(investorId: string | undefined) {
  return useQuery({
    queryKey: ["investor", investorId],
    queryFn: () => apiGet<InvestorRecord>(`/investors/${investorId}`),
    enabled: !!investorId,
  });
}

export function useCurrentInvestor() {
  return useQuery({
    queryKey: ["investor", "me"],
    queryFn: () => apiGet<InvestorRecord>("/investors/me"),
    retry: false,
  });
}

export function useCreateInvestor() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (profile: InvestorProfile) => apiPost<InvestorRecord>("/investors", profile),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["investor"] });
    },
  });
}

export function useUpdateInvestor(investorId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (profile: Partial<InvestorProfile>) =>
      apiPut<InvestorRecord>(`/investors/${investorId}`, profile),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["investor", investorId] });
    },
  });
}

export function useInvestorAllocation(investorId: string | undefined) {
  return useQuery({
    queryKey: ["investor", "allocation", investorId],
    queryFn: () => apiGet<AllocationRecord[]>(`/investors/${investorId}/allocation`),
    enabled: !!investorId,
  });
}

export function useUpdateAllocation(investorId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (
      allocations: { assetClass: AssetClass; targetPct: number; criticalDriftPct?: number }[],
    ) => apiPut<AllocationRecord[]>(`/investors/${investorId}/allocation`, allocations),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["investor", "allocation", investorId] });
      queryClient.invalidateQueries({ queryKey: ["portfolio", "drift"] });
    },
  });
}
