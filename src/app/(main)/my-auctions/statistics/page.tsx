import { AuctionStatisticsScreen } from '@/features/auction/components/auction-statistics-screen';

export const metadata = {
  title: 'Thống kê đấu giá | dillustration',
  description:
    'Thống kê tổng hợp các phiên đấu giá bạn đã tạo: doanh thu theo tháng, phân bố trạng thái, lượt đặt giá và danh sách phiên.',
};

export default function AuctionStatisticsPage() {
  return <AuctionStatisticsScreen />;
}
