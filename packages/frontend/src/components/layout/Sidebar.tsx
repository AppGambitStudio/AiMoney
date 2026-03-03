import { Menu } from "antd";
import {
  DashboardOutlined,
  UserOutlined,
  BankOutlined,
  FileTextOutlined,
} from "@ant-design/icons";
import { useNavigate, useLocation } from "react-router-dom";

export function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();

  const items = [
    {
      key: "/",
      icon: <DashboardOutlined />,
      label: "Dashboard",
    },
    {
      key: "/profile",
      icon: <UserOutlined />,
      label: "Investor Profile",
    },
    {
      key: "/brokers",
      icon: <BankOutlined />,
      label: "Broker Connections",
    },
    {
      key: "/news",
      icon: <FileTextOutlined />,
      label: "News & Insights",
    },
  ];

  return (
    <Menu
      theme="dark"
      mode="inline"
      selectedKeys={[location.pathname]}
      items={items}
      onClick={({ key }) => navigate(key)}
    />
  );
}
