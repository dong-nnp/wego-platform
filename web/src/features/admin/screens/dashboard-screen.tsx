'use client';

import { Content, PageHeader } from '@/components/admin';

import { DashboardCharts } from '../components/dashboard-charts';
import { DashboardTraction } from '../components/dashboard-traction';

export function DashboardScreen() {
  return (
    <>
      <PageHeader
        description="Các số liệu tăng trưởng và cơ cấu hệ thống được tổng hợp trực tiếp từ WeGo."
        eyebrow="Trực vận hành"
        icon="dashboard"
        title="Tổng quan vận hành"
      />
      <Content>
        <DashboardTraction />
        <DashboardCharts />
      </Content>
    </>
  );
}
