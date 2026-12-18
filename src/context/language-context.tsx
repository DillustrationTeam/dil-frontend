'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { engToVieMap, engToVieRegex } from './translations/eng-to-vie';
import { extraVieToEngMap, extraVieToEngRegex } from './translations/vie-to-eng';
import { artoraUiVieToEngMap, artoraUiVieToEngRegex } from './translations/artora-ui-vie-to-eng';
import { riskAuctionVieToEngMap, translateRiskSentence } from './translations/risk-auction-i18n';

export type Language = 'VIE' | 'ENG';

const dictionary: Record<string, { VIE: string; ENG: string }> = {
  // Navigation & Workspace
  'Tác phẩm đã sở hữu': { VIE: 'Tác phẩm đã sở hữu', ENG: 'Owned Artworks' },
  'Owned Artworks': { VIE: 'Tác phẩm đã sở hữu', ENG: 'Owned Artworks' },
  'Trade Operations': { VIE: 'Vận hành Trao đổi tranh', ENG: 'Trade Operations' },
  'My Commissions': { VIE: 'Đơn vẽ của tôi', ENG: 'My Commissions' },
  'Sent Requests': { VIE: 'Yêu cầu đã gửi', ENG: 'Sent Requests' },
  'Auctions & Trade': { VIE: 'Đấu giá & Mua bán', ENG: 'Auctions & Trade' },
  'Workroom Chat': { VIE: 'Phòng làm việc', ENG: 'Workroom Chat' },
  'My Vouchers': { VIE: 'Mã giảm giá', ENG: 'My Vouchers' },
  'Client Workspace': { VIE: 'Không gian khách hàng', ENG: 'Client Workspace' },
  
  // Wallet & Payment
  'Ví & Thanh toán': { VIE: 'Ví & Thanh toán', ENG: 'Wallet & Payment' },
  'Ví của tôi': { VIE: 'Ví của tôi', ENG: 'My Wallet' },
  'Nạp tiền': { VIE: 'Nạp tiền', ENG: 'Deposit' },
  'Rút tiền': { VIE: 'Rút tiền', ENG: 'Payout' },
  'Lịch sử giao dịch': { VIE: 'Lịch sử giao dịch', ENG: 'Transaction History' },
  
  // Creator Workspace
  'Commissions': { VIE: 'Đơn hàng & xưởng vẽ', ENG: 'Commissions' },
  'Studio Overview': { VIE: 'Tổng quan xưởng vẽ', ENG: 'Studio Overview' },
  'Incoming Requests': { VIE: 'Yêu cầu mới', ENG: 'Incoming Requests' },
  'Waitlist': { VIE: 'Danh sách chờ', ENG: 'Waitlist' },
  'Art Auctions': { VIE: 'Đấu giá nghệ thuật', ENG: 'Art Auctions' },
  'Doanh thu & Rút tiền': { VIE: 'Doanh thu & Rút tiền', ENG: 'Revenue & Payout' },
  'Tổng quan doanh thu': { VIE: 'Tổng quan doanh thu', ENG: 'Revenue Overview' },
  'Yêu cầu rút tiền': { VIE: 'Yêu cầu rút tiền', ENG: 'Withdrawal Request' },
  'Workstation': { VIE: 'Khu vực làm việc', ENG: 'Workstation' },
  'Artworks Portfolio': { VIE: 'Bộ sưu tập tác phẩm', ENG: 'Artworks Portfolio' },
  'Rate Card & Services': { VIE: 'Bảng giá & Dịch vụ', ENG: 'Rate Card & Services' },
  'Creator Profile': { VIE: 'Hồ sơ họa sĩ', ENG: 'Creator Profile' },
  'Terms & Licensing': { VIE: 'Điều khoản & Bản quyền', ENG: 'Terms & Licensing' },
  'Auto-reply': { VIE: 'Tự động phản hồi', ENG: 'Auto-reply' },
  'Asset & Presets': { VIE: 'Tài nguyên & Presets', ENG: 'Asset & Presets' },
  'Hồ sơ họa sĩ': { VIE: 'Hồ sơ họa sĩ', ENG: 'Creator Profile' },
  'Chỉnh sửa profile họa sĩ': { VIE: 'Chỉnh sửa profile họa sĩ', ENG: 'Edit Artist Profile' },
  
  // Header / Actions
  'Client Mode': { VIE: 'Chế độ khách hàng', ENG: 'Client Mode' },
  'Creator Studio': { VIE: 'Creator Studio', ENG: 'Creator Studio' },
  'Account Settings': { VIE: 'Cài đặt tài khoản', ENG: 'Account Settings' },
  'Sign Out': { VIE: 'Đăng xuất', ENG: 'Sign Out' },
  'Sign In': { VIE: 'Đăng nhập', ENG: 'Sign In' },
  'Join Collective': { VIE: 'Tham gia Collective', ENG: 'Join Collective' },
  'Creator Dashboard': { VIE: 'Bảng điều khiển họa sĩ', ENG: 'Creator Dashboard' },
  'Marketplace': { VIE: 'Chợ nghệ thuật', ENG: 'Marketplace' },
  'Artists': { VIE: 'Tác giả & Họa sĩ', ENG: 'Artists' },
  'Collections': { VIE: 'Bộ sưu tập', ENG: 'Collections' },
  'Đấu giá': { VIE: 'Đấu giá', ENG: 'Auctions' },
  'Phòng làm việc': { VIE: 'Phòng làm việc', ENG: 'Workroom' },
  'Escrow Verified': { VIE: 'Xác thực ký quỹ', ENG: 'Escrow Verified' },
  'Admin Console': { VIE: 'Quản trị quản trị viên', ENG: 'Admin Console' },
  'System Admin': { VIE: 'Quản trị viên', ENG: 'System Admin' },
  'Trợ lý AI Dillustration': { VIE: 'Trợ lý AI Dillustration', ENG: 'Dillustration AI Assistant' },
  'Search curated art...': { VIE: 'Tìm tác phẩm tuyển chọn...', ENG: 'Search curated art...' },
  'Contests': { VIE: 'Cuộc thi', ENG: 'Contests' },
  'Cuộc thi': { VIE: 'Cuộc thi', ENG: 'Contests' },
  'Events': { VIE: 'Sự kiện', ENG: 'Events' },
  'Auctions': { VIE: 'Đấu giá', ENG: 'Auctions' },
  'Trade': { VIE: 'Trao đổi', ENG: 'Trade' },
  'Trao đổi': { VIE: 'Trao đổi', ENG: 'Trade' },
  'Trade & Exchange': { VIE: 'Trao đổi & Giao lưu', ENG: 'Trade & Exchange' },
  'My Trades': { VIE: 'Trao đổi của tôi', ENG: 'My Trades' },
  'Art Trade': { VIE: 'Trao đổi tranh', ENG: 'Art Trade' },
  'Sign in to Trade': { VIE: 'Đăng nhập để trao đổi', ENG: 'Sign in to Trade' },
  'Create Art Trade': { VIE: 'Tạo lời mời trao đổi', ENG: 'Create Art Trade' },
  'Guide': { VIE: 'Hướng dẫn', ENG: 'Guide' },
  'Admin Center': { VIE: 'Quản trị', ENG: 'Admin Center' },
  'Studio': { VIE: 'Studio', ENG: 'Studio' },
  'My Studio': { VIE: 'Xưởng vẽ của tôi', ENG: 'My Studio' },
  'Hồ sơ của tôi': { VIE: 'Hồ sơ của tôi', ENG: 'My Profile' },
  'Trở thành họa sĩ': { VIE: 'Trở thành họa sĩ', ENG: 'Become a Creator' },
  'Duyệt đơn họa sĩ': { VIE: 'Duyệt đơn họa sĩ', ENG: 'Review Creator Apps' },
  'Tìm kiếm...': { VIE: 'Tìm kiếm...', ENG: 'Search...' },
  'Tìm tác phẩm hoặc tác giả': { VIE: 'Tìm tác phẩm hoặc tác giả', ENG: 'Search artworks or artists' },
  'Tìm tên tranh hoặc tác giả…': { VIE: 'Tìm tên tranh hoặc tác giả…', ENG: 'Search artwork title or artist…' },
  'Tìm kiếm': { VIE: 'Tìm kiếm', ENG: 'Search' },
  'Mở tìm kiếm': { VIE: 'Mở tìm kiếm', ENG: 'Open search' },
  'Đóng tìm kiếm': { VIE: 'Đóng tìm kiếm', ENG: 'Close search' },
  'Signed out successfully.': { VIE: 'Đã đăng xuất thành công.', ENG: 'Signed out successfully.' },
  'Search artworks, creators...': { VIE: 'Tìm tác phẩm, họa sĩ...', ENG: 'Search artworks, creators...' },
  'Toggle navigation menu': { VIE: 'Đóng/mở menu điều hướng', ENG: 'Toggle navigation menu' },
  'Guest': { VIE: 'Khách', ENG: 'Guest' },
  'No email': { VIE: 'Chưa có email', ENG: 'No email' },
  'My Auctions': { VIE: 'Đấu giá của tôi', ENG: 'My Auctions' },
  'Forensic Watermark': { VIE: 'Thủy vân số', ENG: 'Forensic Watermark' },
  'Event Jury': { VIE: 'Giám khảo sự kiện', ENG: 'Event Jury' },
  'Cài đặt & Tài khoản': { VIE: 'Cài đặt & Tài khoản', ENG: 'Account & Settings' },
  'Cài đặt hồ sơ': { VIE: 'Cài đặt hồ sơ', ENG: 'Profile Settings' },
  'Cài đặt': { VIE: 'Cài đặt', ENG: 'Settings' },
  'Wallet escrow': { VIE: 'Ví ký quỹ', ENG: 'Wallet escrow' },
  'Released per milestone': { VIE: 'Giải ngân theo từng mốc', ENG: 'Released per milestone' },
  'Expand Sidebar': { VIE: 'Mở rộng thanh bên', ENG: 'Expand Sidebar' },
  'Collapse Sidebar': { VIE: 'Thu gọn thanh bên', ENG: 'Collapse Sidebar' },
  'Platform Control': { VIE: 'Điều hành nền tảng', ENG: 'Platform Control' },
  'Platform Overview': { VIE: 'Tổng quan nền tảng', ENG: 'Platform Overview' },
  'System Overview KPIs': { VIE: 'Chỉ số tổng quan hệ thống', ENG: 'System Overview KPIs' },
  'Platform Fee Config': { VIE: 'Cấu hình phí nền tảng', ENG: 'Platform Fee Config' },
  'Financial Management': { VIE: 'Quản lý tài chính', ENG: 'Financial Management' },
  'Payout Approvals': { VIE: 'Duyệt rút tiền', ENG: 'Payout Approvals' },
  'User Management': { VIE: 'Quản lý người dùng', ENG: 'User Management' },
  'User Accounts': { VIE: 'Tài khoản người dùng', ENG: 'User Accounts' },
  'Creator Verifications': { VIE: 'Duyệt hồ sơ Họa sĩ', ENG: 'Creator Verifications' },
  'Event & Market': { VIE: 'Sự kiện & Thị trường', ENG: 'Event & Market' },
  'Event Operations': { VIE: 'Vận hành sự kiện', ENG: 'Event Operations' },
  'Auction Operations': { VIE: 'Vận hành đấu giá', ENG: 'Auction Operations' },
  'Shipping & Escrow': { VIE: 'Giao nhận & Ký quỹ', ENG: 'Shipping & Escrow' },
  'Trust & Safety': { VIE: 'An toàn & Tin cậy', ENG: 'Trust & Safety' },
  'Content & AI Moderation': { VIE: 'Kiểm duyệt nội dung & AI', ENG: 'Content & AI Moderation' },
  'Dispute Arbitration': { VIE: 'Phân xử tranh chấp', ENG: 'Dispute Arbitration' },
  'Bug Reports': { VIE: 'Báo cáo sự cố', ENG: 'Bug Reports' },
  'Return to Marketplace': { VIE: 'Quay lại Chợ nghệ thuật', ENG: 'Return to Marketplace' },
  'Exit Console': { VIE: 'Thoát trang quản trị', ENG: 'Exit Console' },
};

// Global DOM Auto-Translation Map for Client-side text node replacement
const translationMap: Record<string, string> = {
  // Marketplace & Art Discovery
  'Trao đổi': 'Trade',
  'TRAO ĐỔI': 'TRADE',
  'Trao đổi tranh': 'Art Trade',
  'Trao đổi của tôi': 'My Trades',
  'Khám phá nghệ thuật': 'Explore Art',
  'KHÁM PHÁ NGHỆ THUẬT': 'EXPLORE ART',
  'Chợ tranh dành riêng cho bạn': 'Curated Art Marketplace for You',
  'CHỢ TRANH DÀNH RIÊNG CHO BẠN': 'CURATED ART MARKETPLACE FOR YOU',
  'Khám phá tác phẩm và những nghệ sĩ phù hợp với gu thẩm mỹ của bạn.': 'Discover artwork and artists matching your unique aesthetic style.',
  'Tìm bằng hình ảnh': 'Visual Search',
  'Tim bằng hình ảnh': 'Visual Search',
  'SỰ KIỆN NỔI BẬT': 'FEATURED EVENT',
  'Sự kiện nổi bật': 'Featured Event',
  'Khám phá sự kiện': 'Explore Event',
  'Khám phá': 'Explore',
  'Tìm tác phẩm, nghệ sĩ hoặc phong cách...': 'Search artwork, artist or style...',
  'Bộ lọc': 'Filters',
  'Phong cách': 'Style',
  'PHONG CÁCH': 'STYLE',
  'Khoảng giá': 'Price Range',
  'KHOẢNG GIÁ': 'PRICE RANGE',
  'Đánh giá': 'Rating',
  'ĐÁNH GIÁ': 'RATING',
  'Bản quyền': 'Licensing',
  'BẢN QUYỀN': 'LICENSING',
  'Họa sĩ còn lượt': 'Artist has open slots',
  'Dành cho bạn': 'For You',
  'Đang được chú ý': 'Getting attention',
  'Sắp kết thúc, xếp theo lượt theo dõi': 'Ending soon, ordered by watchers',
  'Chọn theo phong cách và creator bạn từng quan tâm': 'Picked from styles and creators you engaged with',
  'Những phiên đang được nhiều người theo dõi nhất': 'The auctions with the most watchers right now',
  'Ẩn gợi ý': 'Hide picks',
  'Hiện gợi ý': 'Show picks',
  'Sắp mở': 'Opening soon',
  'Tất cả phiên': 'All auctions',
  'phiên': 'auctions',
  'Đang tải…': 'Loading…',
  'Lượt đặt giá · Người theo dõi': 'Bids · Watchers',
  'Bản vật lý': 'Physical copy',
  'Xem phiên': 'View auction',
  'Từ creator bạn theo dõi': 'From a creator you follow',
  'Cùng tầm giá bạn thường đấu': 'In the price range you usually bid',
  'Có thể bạn quan tâm': 'You might like this',
  'Sắp kết thúc trong chưa đầy 1 giờ': 'Ends in less than an hour',
  'Đang theo dõi': 'Following',
  'tác phẩm phù hợp': 'matching artworks',
  'Tất cả đánh giá': 'All Ratings',
  '4★ trở lên': '4★ and above',
  '4.5★ trở lên': '4.5★ and above',
  'Tất cả': 'All',
  'Cá nhân': 'Personal',
  'Thương mại': 'Commercial',
  'Từ': 'Min',
  'Đến': 'Max',
  'Đang tải chợ tranh...': 'Loading marketplace...',
  'Chưa tìm thấy tác phẩm phù hợp': 'No matching artworks found',
  'Xóa bộ lọc': 'Clear filters',
  
  // Collections & Favorites
  'Thư viện cá nhân': 'Personal Library',
  'THƯ VIỆN CÁ NHÂN': 'PERSONAL LIBRARY',
  'Bộ sưu tập & yêu thích': 'Collections & Favorites',
  'Lưu giữ các tác phẩm để quay lại bất cứ lúc nào.': 'Keep your artworks saved to revisit anytime.',
  'Album của bạn': 'Your Albums',
  'Tạo album mới': 'Create New Album',
  'Tên album': 'Album Name',
  'Công khai album': 'Public Album',
  'Tạo album': 'Create Album',
  'Tác phẩm đã thích': 'Liked Artworks',
  'Chưa có tác phẩm yêu thích': 'No liked artworks yet',
  'Khám phá chợ tranh': 'Explore Marketplace',
  'Bỏ yêu thích': 'Remove Favorite',
  'Công khai': 'Public',
  'Riêng tư': 'Private',
  'AI Visual Search': 'AI Visual Search',
  'Tìm phong cách bằng hình ảnh': 'Search Style by Image',
  'Tải ảnh tham khảo để khám phá các tác phẩm có phong cách tương đồng.': 'Upload a reference image to explore artworks with similar styles.',
  'Kéo thả ảnh vào đây hoặc chọn ảnh': 'Drag & drop image here or browse file',
  'Tác phẩm gợi ý': 'Suggested Artworks',
  'kết quả tương đồng': 'matching results',
  'Xem chi tiết tác phẩm': 'View Artwork Details',

  // Wallet & Payment Screens
  'Ví của tôi': 'My Wallet',
  'Nạp tiền': 'Deposit',
  'Rút tiền': 'Payout',
  'Doanh thu': 'Revenue',
  'Số dư khả dụng': 'Available Balance',
  'Số dư ký quỹ': 'Escrow Balance',
  'Lịch sử giao dịch': 'Transaction History',
  'Tất cả loại giao dịch': 'All Transaction Types',
  'Nạp tiền ví': 'Wallet Deposit',
  'Thanh toán đợt vẽ': 'Milestone Payment',
  'Nhận doanh thu': 'Revenue Received',
  'Hoàn tiền': 'Refund',
  'Rút tiền về ngân hàng': 'Withdraw to Bank',
  'Nạp tiền vào ví': 'Deposit into Wallet',
  'Số dư dùng để đặt giá đấu giá, thanh toán tranh nghệ thuật và đặt vẽ tranh.': 'Balance used for auctions, artwork purchases, and custom commissions.',
  'Cổng thanh toán bảo mật': 'Secure Payment Gateway',
  'Chọn nhanh số tiền nạp': 'Quick Select Amount',
  'Hoặc nhập số tiền tùy ý (₫)': 'Or enter custom amount (₫)',
  'Nhập số tiền tối thiểu 10.000 ₫': 'Minimum amount 10,000 ₫',
  'Tối thiểu: 10.000 ₫ · Miễn phí giao dịch': 'Min: 10,000 ₫ · Zero transaction fee',
  'Quét mã VietQR để thanh toán': 'Scan VietQR Code to Pay',
  'Mở trang thanh toán ngân hàng': 'Open Bank Payment Page',
  'Thông tin chuyển khoản': 'Transfer Details',
  'Số tiền cần chuyển:': 'Transfer Amount:',
  'Số tài khoản nhận:': 'Receiving Bank Account:',
  'Chủ tài khoản:': 'Account Holder:',
  'Nội dung chuyển khoản (bắt buộc):': 'Transfer Memo (Required):',
  'Tôi đã chuyển khoản': 'I Have Transferred',
  'Nạp tiền thành công!': 'Deposit Successful!',
  'Xem số dư ví': 'View Wallet Balance',
  'Tạo đơn nạp khác': 'Create Another Deposit',
  'Yêu cầu rút tiền về ngân hàng': 'Request Bank Withdrawal',
  'Tài khoản ngân hàng nhận tiền': 'Receiving Bank Account',
  'Số tiền muốn rút (₫)': 'Withdrawal Amount (₫)',
  'Gửi yêu cầu rút tiền': 'Submit Withdrawal Request',
  'Tên ngân hàng': 'Bank Name',
  'Tên chủ tài khoản': 'Account Holder Name',
  'Số tài khoản': 'Account Number',
  'Xác nhận rút tiền': 'Confirm Withdrawal',
  'Mọi chuyển động của dòng tiền, trong một nơi.': 'Every financial movement, in one place.',
  'Tiền vào': 'Money In',
  'Tiền ra': 'Money Out',
  'Mới nhất trước': 'Newest first',
  'Mới hơn': 'Newer',
  'Cũ hơn': 'Older',
  'Làm mới': 'Refresh',
  'Tổng quan số dư của tài khoản': 'Account balance overview',
  'Trạng thái ví:': 'Wallet status:',
  'Đơn vị tiền tệ:': 'Currency:',
  'Tiền đang tạm giữ': 'Escrow Held',
  'Đang giữ cho các giao dịch': 'Held for active commissions & transactions',
  'Đang chờ rút': 'Pending Payout',
  'Đã gửi yêu cầu, chờ quản trị viên xử lý': 'Request submitted, awaiting Admin processing',
  'Tổng tiền đã rút': 'Total Withdrawn',
  'Các yêu cầu rút đã được xử lý': 'Processed withdrawal requests',
  'Sẵn sàng cho giao dịch của bạn': 'Ready for your transactions',
  'Tra cứu và đối chiếu biến động số dư.': 'Search and verify balance changes.',
  'Đăng nhập để xem ví của bạn': 'Sign in to view your wallet',
  'Số dư và lịch sử giao dịch chỉ hiển thị cho chủ tài khoản.': 'Balance and transaction history are visible to account holder only.',
  'Giao dịch': 'Transaction',
  'Thời gian': 'Time',
  'Nội dung': 'Description / Note',
  'Chiều': 'Direction',
  'Số tiền': 'Amount',
  'Số dư sau giao dịch': 'Balance After',
  'Không tìm thấy giao dịch phù hợp': 'No matching transactions found',
  'Ví của bạn chưa có giao dịch': 'Your wallet has no transactions yet',
  'Thử đổi khoảng thời gian hoặc xóa bộ lọc để xem thêm.': 'Try changing date range or clearing filters.',
  'Các khoản tiền vào và tiền ra sẽ xuất hiện tại đây khi bạn bắt đầu giao dịch.': 'Incoming and outgoing funds will appear here when transactions occur.',
  'Loại giao dịch': 'Transaction Type',
  'Tất cả giao dịch': 'All Transactions',
  'Chiều giao dịch': 'Transaction Direction',
  'Tiền vào & tiền ra': 'Money In & Money Out',
  'Từ ngày': 'From Date',
  'Đến ngày': 'To Date',
  'Áp dụng': 'Apply',
  'Ngày giao dịch theo giờ Việt Nam (GMT+7).': 'Transaction date in Vietnam Time (GMT+7).',
  'Vui lòng đăng nhập để thực hiện nạp tiền.': 'Please sign in to deposit funds.',
  'Số tiền nạp tối thiểu là 10.000 ₫.': 'Minimum deposit amount is 10,000 ₫.',
  'Tạo đơn nạp tiền thất bại. Vui lòng thử lại.': 'Failed to create deposit order. Please try again.',
  'Không thể kiểm tra trạng thái đơn.': 'Unable to verify order status.',
  'Phương thức thanh toán:': 'Payment Method:',
  'Chuyển khoản VietQR qua SePay': 'VietQR Transfer via SePay',
  'Hệ thống tự động ghi nhận tiền vào ví trong vòng 1-3 phút sau khi chuyển khoản thành công.': 'System automatically credits your wallet within 1-3 minutes after successful transfer.',
  'Đang khởi tạo đơn…': 'Initializing order…',
  'Đã sao chép vào bộ nhớ tạm!': 'Copied to clipboard!',
  'Đang kiểm tra...': 'Checking status...',
  'Chuyển số dư tích lũy từ hoạt động vẽ tranh và đấu giá về tài khoản ngân hàng nội địa Việt Nam.': 'Transfer accumulated balance from commissions and auctions to domestic Vietnamese bank account.',
  'Tạo yêu cầu rút tiền': 'Create Payout Request',
  'Bạn chưa có tài khoản ngân hàng nào để nhận tiền.': 'You do not have any receiving bank account.',
  'Thêm tài khoản ngân hàng': 'Add Bank Account',
  'Chọn tài khoản nhận tiền': 'Select Receiving Bank Account',
  'Mặc định': 'Default',
  'Tối thiểu 50.000 ₫': 'Minimum 50,000 ₫',
  'Ghi chú (tùy chọn)': 'Notes (optional)',
  'Thời gian giải ngân thông thường từ 1-24 giờ làm việc. Phí rút tiền: Miễn phí.': 'Processing time 1-24 working hours. Withdrawal fee: Free.',
  'Lịch sử yêu cầu rút tiền': 'Payout Request History',
  'Chưa có yêu cầu rút tiền nào.': 'No payout requests yet.',
  'Tài khoản ngân hàng': 'Bank Accounts',
  'Thêm tài khoản mới': 'Add New Account',
  'Tên chủ tài khoản (in hoa, không dấu)': 'Account Holder Name (UPPERCASE)',
  'Hủy': 'Cancel',
  'Lưu': 'Save',
  'Chờ xử lý': 'Pending',
  'Đã duyệt': 'Approved',
  'Đang chuyển khoản': 'Processing',
  'Thành công': 'Completed',
  'Bị từ chối': 'Rejected',
  'Đã hủy': 'Cancelled',

  // Workroom & Auctions & Chat
  'Phòng làm việc & Trao đổi hợp đồng': 'Workroom & Contract Exchange',
  'Mỗi đơn đặt vẽ hoặc phiên đấu giá sẽ có một phòng làm việc riêng để tác giả và khách hàng trao đổi phác thảo, duyệt tiến độ và gửi tệp hoàn thiện. Phòng được mở từ đơn hàng hoặc từ phiên đấu giá.': 'Each commission order or auction has a dedicated workroom for creator and client to exchange sketches, approve progress, and deliver final files.',
  'Mọi tin nhắn và tệp trao đổi đều được lưu làm bằng chứng ký quỹ': 'All messages and files are stored as escrow proof',
  'Mở từ sàn đấu giá': 'Open from auction marketplace',
  'Về trang chủ': 'Back to Home',
  'Sàn đấu giá tác phẩm nghệ thuật': 'Art Auction Marketplace',
  'Đấu giá tuyển chọn': 'Curated auctions',
  'Đấu giá tác phẩm nghệ thuật': 'Art auctions',
  'Theo dõi phiên đấu giá, sở hữu tác phẩm độc bản.': 'Follow live auctions and discover one-of-a-kind art.',
  'Đấu giá trực tiếp các bức tranh kỹ thuật số độc bản có bản quyền xác thực.': 'Live auctions for authenticated exclusive digital artworks.',
  'Mở phiên đấu giá': 'Launch Auction',
  'Mở phiên đấu giá mới': 'Launch New Auction',
  'Đăng tác phẩm đấu giá': 'List an artwork',
  'Làm mới danh sách': 'Refresh list',
  'Đang diễn ra': 'Live / Active',
  'Sắp diễn ra': 'Upcoming',
  'Đã hoàn tất': 'Settled',
  'Tất cả trạng thái': 'All Statuses',
  'Tìm theo tên tranh...': 'Search by artwork title...',
  'Sắp kết thúc': 'Ending Soon',
  'Giá cao nhất': 'Highest Price',
  'Giá thấp nhất': 'Lowest Price',
  'Nhiều lượt đặt giá': 'Most Bids',
  'Mới nhất': 'Newest',
  'Không tìm thấy phiên đấu giá nào': 'No auctions found',
  'Hãy thử thay đổi bộ lọc trạng thái hoặc mở phiên đấu giá mới ngay hôm nay.': 'Try changing status filters or launch a new auction today.',
  'Chưa có ảnh xem trước': 'No preview image available',
  'Tác phẩm độc bản': 'Exclusive Artwork',
  'Tranh đấu giá': 'Auction artwork',
  'Kỹ thuật số': 'Digital',
  'Chờ chốt kết quả': 'Awaiting results',
  'Xem kết quả': 'View results',
  'Xem phiên đấu giá': 'View auction',
  'Đang mở...': 'Opening...',
  'Đã kết thúc': 'Ended',
  'Đã chốt': 'Settled',
  'Hết hạn thanh toán': 'Payment expired',
  'Không tải được danh sách phiên đấu giá.': 'Could not load the auction list.',
  'lượt đặt': 'bids',
  'quan tâm': 'watchers',
  'Xem chi tiết & Đặt giá': 'View Details & Bid',
  'Đang tải thêm...': 'Loading more...',
  'Tải thêm phiên đấu giá': 'Load More Auctions',
  'Khiếu nại': 'Dispute / Claim',
  'Duyệt mốc': 'Approve Milestone',
  'Kho file': 'File Vault',
  'Kho tệp gốc': 'Original File Vault',
  'Bàn giao & Tải tệp HD': 'Deliver & Download HD Files',
  'Tiến độ & Hạn chót': 'Progress & Deadline',
  'An toàn 100%': '100% On Track',
  'Cần chú ý': 'Attention Needed',

  // Remaining screen copy
  '-- Bấm để chọn tác phẩm từ thư viện của bạn --': '-- Select an artwork from your library --',
  'AI trả lời ngay khi khách hàng gửi đề bài mới.': 'AI replies as soon as a client sends a new brief.',
  'Ban tổ chức': 'Organizers',
  'Đề bài yêu cầu dự án đặt vẽ': 'Commission Project Brief',
  'Bài #AURA-014': 'Entry #AURA-014',
  'Bàn giao Sản Phẩm Hoàn Chỉnh': 'Deliver Final Artwork',
  'Bình luận ({comments.length})': 'Comments ({comments.length})',
  'Bước: +{formatVnd(auction.bidStep)}': 'Bid step: +{formatVnd(auction.bidStep)}',
  'Bạn': 'You',
  'Bạn chưa có thông báo nào.': 'You have no notifications yet.',
  'Bạn có quyền sở hữu tác phẩm và tải tệp gốc chất lượng cao.': 'You own this artwork and can download the high-resolution original.',
  'Bạn muốn hỏi gì trước?': 'What would you like to ask?',
  'Bạn định giá và chia tiền theo cột mốc. khách hàng chỉ chọn gói, không sửa các mốc này.': 'Set your price and split payment into milestones. Clients choose a package but cannot change its milestones.',
  'BẢNG GIÁ DỊCH VỤ CREATOR (RATE CARD)': 'CREATOR RATE CARD',
  'Bản nháp tự động lưu': 'Draft saved automatically',
  'Bản quyền thương mại kỹ thuật số': 'Digital commercial license',
  'Bảng xếp hạng & Wall of Fame': 'Leaderboard & Wall of Fame',
  'Bảo Vệ Thanh Toán ký quỹ An Toàn': 'Secure Escrow Payment Protection',
  'Bất đồng ý kiến không thể duyệt/sửa mốc phác thảo': 'Unable to agree on approving or revising the sketch milestone',
  'Bật để đăng ký hoặc cập nhật giá trần ở lần đặt giá này.': 'Enable to set or update your maximum bid with this bid.',
  'Bị đè giá': 'Outbid',
  'Bốn mốc, một hành trình sáng tạo.': 'Four milestones, one creative journey.',
  'Bộ sưu tập lưu trữ vĩnh viễn của cộng đồng.': 'The community’s lasting collection.',
  'CCCD/CMND đã nộp': 'Submitted ID documents',
  'Chi Tiết Danh Sách Mốc Tiến Độ': 'Milestone Details',
  'Chính sách chỉnh sửa:': 'Revision policy:',
  'Chính sách hủy:': 'Cancellation policy:',
  'Chúc mừng! Bạn đã thắng phiên đấu giá này.': 'Congratulations! You won this auction.',
  'Chưa có cuộc trò chuyện nào.': 'No conversations yet.',
  'Chưa có lượt đặt giá nào. Hãy là người đầu tiên!': 'No bids yet. Be the first to bid!',
  'Chưa có tin nhắn nào trong phòng làm việc': 'No messages in this workroom yet',
  'Chưa có ảnh xem thử.': 'No preview image available.',
  'Chạm vào vô hạn': 'Touch the Infinite',
  'Chấp nhận giá': 'Accept offer',
  'Chấp nhận giá để chuyển sang bước ký quỹ. phòng làm việc chỉ mở sau khi ký quỹ thành công.': 'Accept the offer to proceed to escrow. The workroom opens after escrow is funded.',
  'Chất lượng vẽ không như thỏa thuận': 'Artwork quality does not match the agreement',
  'Chỉnh sửa': 'Edit',
  'Chỉnh sửa & hủy đơn': 'Revisions & cancellations',
  'Chọn 1 đơn để xem chi tiết.': 'Select an application to view its details.',
  'Chọn gói vẽ do họa sĩ cấu hình. Giá và các mốc thanh toán do họa sĩ quyết định.': 'Choose a package configured by the creator. The creator sets its price and payment milestones.',
  'Chọn lý do hủy...': 'Select a cancellation reason...',
  'Chọn lý do khiếu nại...': 'Select a dispute reason...',
  'Họa sĩ chưa cấu hình bảng giá nên chưa thể nhận yêu cầu mới.': 'This creator has not configured a rate card and cannot accept new requests yet.',
  'Họa sĩ không phản hồi / Quá lâu': 'Creator is unresponsive / Excessive delay',
  'Họa sĩ vẽ không đúng thỏa thuận đề bài ban đầu': 'The creator’s work does not match the original brief',
  'Họa sĩ xác nhận trước; khách hàng ký quỹ sau khi thống nhất giá.': 'The creator confirms first; the client funds escrow after agreeing on the price.',
  'Họa sĩ đã bàn giao Gói tệp gốc HD!': 'The creator has delivered the HD original files!',
  'Họa sĩ đã gửi đề xuất giá mới': 'The creator sent a new price offer',
  'Cuộc thi minh họa số dành cho những thế giới chưa từng được kể. Đăng ký đến hết 20/10/2026.': 'A digital illustration contest for worlds yet to be told. Entries open until Oct 20, 2026.',
  'Câu trả lời AI có thể gửi ngay cho khách.': 'AI answers can be sent to clients instantly.',
  'Công bố giải thưởng': 'Announce winners',
  'Cảm ơn bạn đã gửi đánh giá!': 'Thank you for your review!',
  'Cần đăng nhập để xem phòng làm việc': 'Sign in to view your workrooms',
  'Cập nhật hôm nay': 'Updated today',
  'Dillustration · Không gian cho sáng tạo': 'Dillustration · A space for creativity',
  'Doanh thu gộp': 'Gross revenue',
  'Doanh thu gộp: {formatVnd(b.grossAmount)}': 'Gross revenue: {formatVnd(b.grossAmount)}',
  'Duyệt đơn họa sĩ': 'Review creator applications',
  'Dành cho mọi nét vẽ': 'For every kind of art',
  'Dự án đã kết thúc. Phòng trao đổi hiện đã khóa lưu trữ.': 'This project has ended. The conversation is now archived.',
  'FAQ tự động': 'Automated FAQ',
  'Tệp gốc HD đã được bàn giao!': 'HD original files have been delivered!',
  'Tệp gốc HD được bàn giao sau khi duyệt xong tất cả các bản phác thảo.': 'HD original files are delivered after all sketches are approved.',
  'Tệp này sẽ được lưu trữ bảo mật trên AWS S3 Private và chỉ mở link tải khi khách hàng hoàn tất nghiệm thu.': 'This file is securely stored in private AWS S3. Its download link becomes available after client approval.',
  'Tệp vẽ gốc HD sẽ tự động mở khóa sau khi tất cả các mốc phác thảo được duyệt.': 'HD original artwork unlocks automatically after all sketch milestones are approved.',
  'Ghi chú / Lý do điều chỉnh cho khách hàng (Tùy chọn)': 'Note / Reason for changes (optional)',
  'Giai đoạn hiện tại': 'Current stage',
  'Giá gói': 'Package price',
  'Giá gói:': 'Package price:',
  'Giá hiện tại:': 'Current price:',
  'Giá hợp đồng:': 'Contract price:',
  'Giá mốc:': 'Milestone price:',
  'Giá đang dẫn đầu': 'Leading bid',
  'Giá đề xuất mới (VND)': 'New proposed price (VND)',
  'Giảm tối đa: {formatVnd(v.maxDiscountAmount)}': 'Maximum discount: {formatVnd(v.maxDiscountAmount)}',
  'Giới hạn giá trần tối đa (₫):': 'Maximum bid cap (₫):',
  'Gói đặt vẽ': 'Commission package',
  'Gói dịch vụ {packageIndex + 1}': 'Service package {packageIndex + 1}',
  'Gói {packageIndex + 1}': 'Package {packageIndex + 1}',
  'Gửi Khiếu Nại Tranh Chấp': 'Submit a dispute',
  'Gửi khiếu nại thất bại': 'Failed to submit dispute',
  'Gửi điểm': 'Submit score',
  'Gửi đánh giá thất bại': 'Failed to submit review',
  'Head Jury phê duyệt kết quả': 'Head Jury approves the results',
  'Hãy gửi lời chào hoặc đính kèm tệp phác thảo để bắt đầu trao đổi chi tiết dự án nha!': 'Say hello or attach a sketch to start discussing your project.',
  'HẠN DỰ KIẾN (DELIVERY TARGET)': 'ESTIMATED DELIVERY DATE',
  'Hạn chót:': 'Deadline:',
  'Hạn hoàn thành mới (Tùy chọn)': 'New completion deadline (optional)',
  'Hệ số bản quyền': 'License multiplier',
  'Hồ sơ đã được chuyển tới Ban Trọng tài. Tiền ký quỹ đã được tạm khóa để chờ thẩm định.': 'Your case was sent to the arbitration team. Escrow funds are frozen pending review.',
  'Hỗ trợ JPG, PNG, WEBP (Tối đa 25MB). Tự động gắn dấu chìm.': 'JPG, PNG, WEBP supported (up to 25 MB). Watermark applied automatically.',
  'Hỗ trợ ZIP, RAR, PSD, AI, PNG (Tối đa 250MB)': 'ZIP, RAR, PSD, AI, PNG supported (up to 250 MB)',
  'Hủy đơn hàng & Hoàn tiền': 'Cancel order & issue refund',
  'Khi người mua đặt giá, số tiền tương ứng sẽ được tự động phong tỏa trong ví của họ.': 'When a buyer places a bid, the corresponding amount is held in their wallet.',
  'Khung xem bản phác thảo — Nhấn vào ảnh để xem kích thước lớn & phản hồi mốc': 'Sketch preview — click the image to enlarge and review the milestone',
  'Khách hàng đã nhận được thông báo để kiểm tra và nghiệm thu đơn hàng.': 'The client has been notified to review and approve the delivery.',
  'Khách hàng đã nhận được thông báo để xem và duyệt mốc này.': 'The client has been notified to review and approve this milestone.',
  'Khách hàng đòi hỏi yêu cầu ngoài thỏa thuận ban đầu': 'The client requested work beyond the original agreement',
  'Không có phiên đấu giá nào trong mục này.': 'No auctions in this section.',
  'Không có đơn nào ở trạng thái này.': 'No applications with this status.',
  'Không gian chấm điểm': 'Scoring workspace',
  'Không thể bàn giao tệp gốc': 'Unable to deliver original files',
  'Không thể nộp bản phác thảo': 'Unable to submit sketch',
  'Không tìm thấy phiên đấu giá': 'Auction not found',
  'Không tìm thấy phòng trao đổi đơn đặt vẽ': 'Commission workroom not found',
  'Không tìm thấy tác phẩm.': 'Artwork not found.',
  'Không tải được số dư ví. Hãy tải lại trang trước khi ký quỹ.': 'Could not load your wallet balance. Reload before funding escrow.',
  'Khởi điểm: {formatVnd(auction.startPrice)}': 'Starting bid: {formatVnd(auction.startPrice)}',
  'Kéo thả để di chuyển tự do · Lăn chuột để zoom': 'Drag to move · Scroll to zoom',
  'Kéo và thả tệp gốc HD tại đây': 'Drag and drop HD original files here',
  'Kéo và thả tệp phác thảo / demo tại đây': 'Drag and drop a sketch or demo file here',
  'Kênh: {r.channel}': 'Channel: {r.channel}',
  'Ký quỹ để mở phòng làm việc': 'Fund escrow to open the workroom',
  'Kế hoạch các mốc vẽ (Milestone plan)': 'Artwork milestone plan',
  'Kết quả chính thức · AURA 2026': 'Official results · AURA 2026',
  'Kết quả đánh giá tiến độ': 'Progress assessment results',
  'Link tải tệp gốc được tạo bảo mật trực tiếp từ AWS S3 Private, có hiệu lực trong 15 phút.': 'A secure download link for the original file is generated from private AWS S3 and expires in 15 minutes.',
  'Lý do khác': 'Other reason',
  'Lý do từ chối: {p.rejectReason}': 'Rejection reason: {p.rejectReason}',
  'Lưu nháp': 'Save draft',
  'Lưu và mở đăng ký': 'Save and open registration',
  'Lượt xem': 'Views',
  'Lịch sử giao dịch ví theo giờ Việt Nam': 'Wallet transaction history in Vietnam time',
  'Lịch sử đặt giá ({bids.length})': 'Bid history ({bids.length})',
  'Lộ trình cuộc thi': 'Contest roadmap',
  'Minh họa số': 'Digital illustration',
  'Minh họa, concept art, truyện tranh, 3D và mixed media.': 'Illustration, concept art, comics, 3D, and mixed media.',
  'MÔ TẢ YÊU CẦU CHI TIẾT': 'DETAILED PROJECT DESCRIPTION',
  'Mã giảm giá cho thanh toán': 'Payment discount code',
  'Mã phiên: #{bid.auctionId.slice(0, 8).toUpperCase()}': 'Auction ID: #{bid.auctionId.slice(0, 8).toUpperCase()}',
  'Mốc #{ms.sequence}': 'Milestone #{ms.sequence}',
  'Mốc #{ms.sequence}: {ms.title}': 'Milestone #{ms.sequence}: {ms.title}',
  'Mời ban giám khảo': 'Invite judges',
  'Mời thành viên': 'Invite members',
  'Mở phòng làm việc': 'Open workroom',
  'Mở phiên đấu giá tác phẩm mới': 'Create a new artwork auction',
  'MỤC ĐÍCH SỬ DỤNG': 'INTENDED USE',
  'Mức đặt tối thiểu tiếp theo:': 'Next minimum bid:',
  'Nghi vấn tác phẩm sử dụng AI hoặc kém chất lượng': 'Suspected AI-generated or low-quality artwork',
  'Ngày tạo:': 'Created:',
  'Người giữ giấc mơ': 'Dreamkeeper',
  'Người tạo phiên đấu giá': 'Auction creator',
  'Nhận xét của BGK': 'Judge comments',
  'Nhập mã xác minh': 'Enter verification code',
  'Nạp tiền ký quỹ bảo đảm đơn hàng ({(commission.finalPrice ?? 0).toLocaleString(\'vi-VN\')}đ)': 'Fund escrow for this order ({(commission.finalPrice ?? 0).toLocaleString(\'vi-VN\')} VND)',
  'Nạp tiền qua SePay. Khi SePay xác nhận thanh toán, tiền vào ví; bạn dùng số dư ví để ký quỹ đơn vẽ.': 'Deposit through SePay. Once payment is confirmed, use your wallet balance to fund the commission escrow.',
  'Nếu có người trả giá cao hơn, tiền phong tỏa của người trả giá trước sẽ lập tức được hoàn trả vào ví.': 'If someone places a higher bid, the previous bidder’s held funds are immediately returned to their wallet.',
  'Nộp bản phác thảo thành công!': 'Sketch submitted successfully!',
  'Nộp bản vẽ phác thảo': 'Submit work-in-progress sketch',
  'PNG, JPG, WEBP · tối đa 10 MB': 'PNG, JPG, WEBP · up to 10 MB',
  'PNG, JPG, WEBP · tối đa 25 MB': 'PNG, JPG, WEBP · up to 25 MB',
  'Phiên Đấu Giá Của Tôi': 'My Auctions',
  'Phiên đấu giá có thể đã bị xóa hoặc không tồn tại.': 'This auction may have been deleted or no longer exists.',
  'Phong cách chính': 'Primary style',
  'Phân vai Head Jury để duyệt kết quả cuối cùng.': 'Assign a Head Jury member to approve the final results.',
  'Phòng trao đổi có thể chưa được tạo hoặc bạn không có quyền truy cập.': 'The workroom may not exist yet, or you may not have access.',
  'Phản hồi hữu ích?': 'Was this response helpful?',
  'Hồ sơ tác phẩm đang được cập nhật.': 'Portfolio is being updated.',
  'Quay lại': 'Go back',
  'Quy chế sàn đấu giá:': 'Auction rules:',
  'Quá hạn chót hoàn thành': 'The completion deadline has passed',
  'Quá hạn chót hoàn thành mà không có thỏa thuận': 'The deadline passed without an agreed extension',
  'Quản lý phiên đấu giá cá nhân': 'Manage your auctions',
  'Rate Card & Dịch vụ': 'Rate Card & Services',
  'Sau khi phiên đấu giá kết thúc thành công, quyền sở hữu tác phẩm và quyền tải tệp tranh gốc sẽ tự động chuyển cho người thắng cuộc.': 'After a successful auction, artwork ownership and access to the original files transfer automatically to the winner.',
  'Sau khi thanh toán,': 'After payment,',
  'Sau khi tạo hồ sơ, bạn sẽ cấu hình gói giá và các cột mốc tại màn Rate Card.': 'After creating your profile, configure packages and milestones in the Rate Card.',
  'Sản phẩm mẫu': 'Sample work',
  'Sản phẩm mẫu (ảnh upload)': 'Sample work (uploaded image)',
  'Số dư khả dụng:': 'Available balance:',
  'Số lần sửa:': 'Revisions used:',
  'Số lượt nhận đơn': 'Available commission slots',
  'Số lượt đang nhận đơn': 'Open commission slots',
  'Số tiền ký quỹ còn lại đã được hoàn trả vào ví của bạn.': 'The remaining escrow balance has been refunded to your wallet.',
  'Số tiền nạp (VND)': 'Deposit amount (VND)',
  'Sử dụng thương mại / branding': 'Commercial use / branding',
  'Thiết lập cuộc thi trong 3 bước ngắn gọn.': 'Set up your contest in three simple steps.',
  'Thiết lập phụ phí theo mục đích sử dụng của khách hàng.': 'Set license fees based on the client’s intended use.',
  'Thêm cột mốc': 'Add milestone',
  'Thêm gói giá': 'Add package',
  'Thông báo': 'Notifications',
  'Thương lượng & Đề xuất lại hợp đồng': 'Negotiate & send a revised offer',
  'Thể lệ và tiêu chí chấm': 'Rules and judging criteria',
  'Thời hạn cam kết': 'Committed deadline',
  'Thử lại': 'Try again',
  'Tiền cọc đang giữ:': 'Deposit currently held:',
  'Tiền nạp qua SePay vào ví. Khoản ký quỹ được giữ cho đơn và trả họa sĩ theo từng cột mốc khách hàng duyệt.': 'Funds deposited through SePay go to your wallet. Escrow is released to the creator as the client approves each milestone.',
  'Tiền đang giữ ký quỹ:': 'Funds held in escrow:',
  'Tiền đang khóa cọc:': 'Deposit currently locked:',
  'Trạng thái ký quỹ:': 'Escrow status:',
  'Trần {formatVnd(activeAutoBidCap)}': 'Cap {formatVnd(activeAutoBidCap)}',
  'Trợ lý nghệ thuật Dillustration': 'Dillustration Art Assistant',
  'TÊN DỰ ÁN': 'PROJECT NAME',
  'Tác giả:': 'Artist:',
  'Tác phẩm nổi bật tuần này': 'Featured artwork of the week',
  'Tên ngân hàng (Vietcombank, MB, Techcombank...)': 'Bank name (Vietcombank, MB, Techcombank...)',
  'Tính năng giám sát tiến độ thông minh (UC50):': 'Smart progress monitoring (UC50):',
  'Tóm tắt các mốc thanh toán ký quỹ': 'Escrow milestone summary',
  'Tôi đã kiểm tra dữ liệu và hiểu tác động của thao tác này.': 'I have reviewed the information and understand the impact of this action.',
  'Tạo sự kiện mới': 'Create event',
  'Tải tệp tác phẩm gốc': 'Upload original artwork file',
  'Tải trọn bộ tệp vẽ gốc HD sắc nét (.PSD,.PNG,.ZIP)': 'Download the full set of high-resolution original files (.PSD, .PNG, .ZIP)',
  'Tối thiểu: {formatVnd(minimumNextBid)}': 'Minimum: {formatVnd(minimumNextBid)}',
  'Tổng dự kiến': 'Estimated total',
  'Tổng giá các mốc = Giá gói': 'Milestone total = package price',
  'Tổng giá gói tính theo cột mốc': 'Package total calculated from milestones',
  'Tổng giá trị đơn hàng': 'Total order value',
  'Tổng lượt đang mở cho khách đặt hàng.': 'Total slots currently open for client orders.',
  'Tổng tiền đang khóa cọc': 'Total deposits currently held',
  'Tổng trọng số phải bằng 100%.': 'Total weights must equal 100%.',
  'Từ chối': 'Decline',
  'Vinh danh những tác phẩm đã mở rộng biên giới của nghệ thuật minh họa số.': 'Celebrating works that push the boundaries of digital illustration.',
  'Vui lòng chờ kiểm duyệt viên xét duyệt, chúng tôi sẽ thông báo khi có kết quả.': 'Please wait for moderator review. We will notify you when a decision is made.',
  'Vui lòng đăng nhập để trò chuyện với trợ lý.': 'Please sign in to chat with the assistant.',
  'Vui lòng đăng nhập để xem các phiên bạn đang tham gia đấu giá.': 'Please sign in to view the auctions you are participating in.',
  'Ví Dillustration': 'Dillustration Wallet',
  'Về xưởng vẽ': 'Back to Studio',
  'Dấu chìm bảo vệ tác quyền sẽ tự động chèn đè lên ảnh này trước khi khách hàng xem.': 'A copyright watermark will be applied to this image before the client views it.',
  'Xem thể lệ': 'View rules',
  'Xem ví hoặc nạp tiền': 'View wallet or deposit funds',
  'Xuất sắc': 'Excellent',
  'Xóa gói': 'Delete package',
  'Xử lý hủy thất bại': 'Failed to process cancellation',
  'Xử lý thất bại': 'Operation failed',
  'Yêu cầu Ban Quản trị / Trọng tài can thiệp giải quyết': 'Request intervention from the administration or arbitration team',
  'Yêu cầu hủy đơn và xử lý hoàn số dư ký quỹ': 'Request order cancellation and refund of the remaining escrow balance',
  'Yêu cầu đã kết thúc.': 'The request has ended.',
  'đang gửi': 'is sending',
  'để kiểm tra số dư và xác nhận.': 'to check your balance and confirm.',
  'Ảnh CCCD/CMND': 'ID card image',
  'Ảnh có dấu chìm bảo vệ': 'Watermarked image',
  '← Danh sách yêu cầu': '← Request list',
  '← Quay lại khám phá': '← Back to discovery',
  '0 tác phẩm · Công khai': '0 artworks · Public',
  '0 tác phẩm · Riêng tư': '0 artworks · Private',
  'Bản quyền sử dụng': 'Usage rights',
  'Bấm để nghiệm thu & tải tệp về thiết bị.': 'Click to approve delivery and download the file.',
  'Cần nạp thêm': 'Additional deposit required:',
  'Ghi chú:': 'Note:',
  'Hạn dùng:': 'Expires:',
  'Khách hàng': 'Client',
  'Lịch nhắc nhở tự động': 'Automated reminders',
  'Lộ trình mốc:': 'Milestone roadmap:',
  'MÃ ĐƠN HÀNG: #CMD-': 'ORDER ID: #CMD-',
  'Mô tả & Yêu cầu phong cách nghệ thuật': 'Description & art style requirements',
  'Một thành phố trôi nổi được nuôi bằng ký ức, nơi người gác cổng bảo vệ giấc mơ cuối cùng của nhân loại.': 'A floating city sustained by memories, where a gatekeeper protects humanity’s last dream.',
  'Mức giảm (%)': 'Discount (%)',
  'Mức giảm (₫)': 'Discount (₫)',
  'Phiên làm việc: 12:40': 'Session: 12:40',
  'Phong cách:': 'Style:',
  'Thêm bảng màu': 'Add color palette',
  'Thêm asset mới': 'Add new asset',
  'Tiếp tục': 'Continue',
  'Trở thành họa sĩ': 'Become a Creator',
  'Trợ lý AI Dillustration': 'Dillustration AI Assistant',
  'Tùy chọn': 'Optional',
  'Tạo hồ sơ họa sĩ': 'Create creator profile',
  'Vòng chung khảo · 14 / 45': 'Final round · 14 / 45',
  'Xóa': 'Delete',
  'bởi': 'by',
  'bởi Ngọc Hà': 'by Ngoc Ha',
  'quay lại đơn cần ký quỹ': 'return to the order to fund escrow',
  'trễ hạn': 'overdue',
  '× giá gốc': '× base price',
  'Đang chờ bản phác thảo Mốc #': 'Waiting for the milestone # sketch',
  'Đang dẫn đầu': 'Leading',
  'Đang hoạt động': 'Active',
  'Đang kết nối lại...': 'Reconnecting...',
  'Đang nộp...': 'Submitting...',
  'Đang tải bảng giá dịch vụ...': 'Loading service rate card...',
  'Đang tải bảng giá…': 'Loading rate card…',
  'Đang tải lên...': 'Uploading...',
  'Đang tải lịch sử giao dịch': 'Loading transaction history',
  'Đang tải trang nghệ sĩ...': 'Loading artist profile...',
  'Đang tải tác phẩm...': 'Loading artwork...',
  'Đang tải yêu cầu…': 'Loading request…',
  'Đang xử lý...': 'Processing...',
  'Điểm số rủi ro trễ hẹn': 'Late delivery risk score',
  'Điểm tổng hợp': 'Overall score',
  'Đánh giá tác phẩm & Dịch vụ': 'Rate the artwork & service',
  'Đã bàn giao tệp Gốc HD!': 'HD original files delivered!',
  'Đã chấp nhận lời mời': 'Invitation accepted',
  'Đã gửi yêu cầu. Đang chờ họa sĩ phản hồi.': 'Request sent. Waiting for the creator to respond.',
  'Đã gửi đơn khiếu nại thành công!': 'Dispute submitted successfully!',
  'Đã lưu thành công.': 'Saved successfully.',
  'Đã xử lý hủy đơn hàng!': 'Order cancellation processed!',
  'Đăng ký tham gia': 'Register to participate',
  'Đăng tải': 'Uploaded',
  'Đơn chưa thể ký quỹ hoặc đã được ký quỹ.': 'This order cannot be funded yet or has already been funded.',
  'Đơn hiện tại của bạn': 'Your current application',
  'Đơn hàng tối thiểu (₫)': 'Minimum order amount (₫)',
  'Đơn hàng đang trong quá trình khiếu nại tranh chấp (Disputed)': 'This order is under dispute',
  'Đơn tối thiểu:': 'Minimum order:',
  'Đặt đặt vẽ': 'Request a commission',
  'Đặt giá bằng Auto-bid': 'Place bid with Auto-bid',
  'Đề cử giải Kỹ thuật xuất sắc': 'Nominate for Technical Excellence',
  'Định dạng:': 'Format:',
  'Đồng ý hủy từ cả 2 phía': 'Both parties agreed to cancel',
  'Đóng': 'Close',
  'Ảnh trước': 'Previous image',
  'Ảnh sau': 'Next image',
  'Thu nhỏ (-)': 'Zoom out (-)',
  'Phóng to (+)': 'Zoom in (+)',
  'Đặt lại khung nhìn (100%)': 'Reset view (100%)',
  'Đóng pop-up': 'Close dialog',
  'Đóng biểu mẫu': 'Close commission form',
  'Ví dụ: Minh họa nhân vật Game (để trống sẽ tự lấy tên gói vẽ)': 'Example: Game character illustration (leave blank to use the package name)',
  'Mô tả chi tiết phong cách, màu sắc, kích thước và yêu cầu nhân vật…': 'Describe the style, colors, dimensions, and character requirements…',
  'Phiên đã hết giờ': 'Auction has ended',
  'Làm mới lịch sử': 'Refresh history',
  'Để trống nếu không áp dụng': 'Leave blank if not applicable',
  'Để trống nếu không bảo lưu': 'Leave blank if not reserved',
  'Ví dụ: Violet afternoon': 'Example: Violet afternoon',
  'Chia sẻ cảm hứng hoặc câu chuyện phía sau tác phẩm...': 'Share the inspiration or story behind your artwork...',
  'Nhập tag và Enter': 'Enter a tag and press Enter',
  'Thêm FAQ': 'Add FAQ',
  'Tên khách': 'Client name',
  'Tên dự án': 'Project name',
  'Cuộc trò chuyện mới': 'New conversation',
  'Hữu ích': 'Helpful',
  'Chưa hữu ích': 'Not helpful',
  'Đặt câu hỏi cho trợ lý nghệ thuật...': 'Ask the art assistant a question...',
  'Gửi câu hỏi': 'Send question',
  'Nhập mã đơn đặt vẽ': 'Enter commission ID',
  'Nhập lý do...': 'Enter a reason...',
  'Tìm theo tên đơn hoặc đối tác…': 'Search by order or partner…',
  'Tiến độ và rủi ro hạn chót': 'Progress and deadline risk',
  'Hủy đơn hàng hoặc mở khiếu nại': 'Cancel order or open a dispute',
  'Chia sẻ cảm nhận về giao tiếp, thái độ làm việc và chất lượng nét vẽ của họa sĩ...': 'Share your thoughts on communication, professionalism, and artwork quality...',
  'Ví dụ: Cần nới thêm 3 ngày do gói vẽ có thêm background chi tiết...': 'Example: Please allow 3 more days because the package now includes a detailed background...',
  'Ghi rõ diễn biến sự việc, các điểm mâu thuẫn và nguyện vọng mong muốn giải quyết...': 'Describe what happened, the points of disagreement, and your desired resolution...',
  'Nhấn vào ảnh để chọn ảnh khác': 'Click the image to choose another',
  'Chọn hoặc gõ phong cách của bạn': 'Choose or type your style',
  'Xóa tài khoản này': 'Delete this account',
  'Cửa sổ trợ lý AI': 'AI assistant window',
  'Mở trang trợ lý đầy đủ': 'Open the full assistant',
  'Tải lại hội thoại': 'Reload conversation',
  'Nhập câu hỏi...': 'Enter a question...',
  'Cần đăng nhập': 'Sign in required',
  'Đóng trợ lý AI': 'Close AI assistant',
  'Mở trợ lý AI': 'Open AI assistant',
  'Chuyển sang English': 'Switch to English',
  'Chuyển sang Tiếng Việt': 'Switch to Vietnamese',
  'Chuyển sang Chế độ Sáng': 'Switch to light mode',
  'Chuyển sang Chế độ Tối': 'Switch to dark mode',
  'Ẩn thanh công cụ': 'Hide toolbar',
  'Hiện thanh công cụ': 'Show toolbar',
  'Tổng quan ví': 'Wallet overview',
  'Bảng giao dịch, có thể cuộn ngang': 'Transactions table, scrollable horizontally',
  'Phân trang giao dịch': 'Transaction pagination',
  'Nhắn tin': 'Send message',
  'Cover': 'Cover image',
  'Đang tải số liệu': 'Loading metrics',
  'Tên cột mốc': 'Milestone name',
  'Giá cột mốc': 'Milestone price',
  'Vai trò của': 'Role of',
  'Trọng số': 'Weight',
  'Tên tiêu chí': 'Criterion name',
  'Điểm bài dự thi': 'Entry score',
  'Tiến trình tạo sự kiện': 'Event creation progress',

  // Notifications, Vouchers & Revenue
  'Trung tâm thông báo': 'Notification Center',
  'mới': 'new',
  'Cập nhật hoạt động đặt vẽ tranh, biến động số dư và diễn biến các phiên đấu giá.': 'Stay updated on custom commissions, wallet balance changes, and auction updates.',
  'Đánh dấu đã đọc tất cả': 'Mark all as read',
  'Tài chính': 'Finance',
  'Đơn hàng': 'Orders',
  'Hệ thống': 'System',
  'Khuyến mãi': 'Promotions',
  'Chỉ chưa đọc': 'Unread only',
  'Không có thông báo nào': 'No notifications',
  'Bạn đã xem hết tất cả thông báo hiện có.': "You've caught up with all notifications.",
  'Đã đọc': 'Read',
  'Chưa đọc': 'Unread',
  'Xem các thông báo cũ hơn': 'View older notifications',
  'Trung tâm mã giảm giá': 'Voucher Hub',
  'Khám phá mã ưu đãi áp dụng cho đặt tranh hoa hồng nghệ thuật và các phiên đấu giá độc quyền.': 'Discover promotional vouchers applicable to art commissions and exclusive auctions.',
  'Quay lại ví': 'Back to Wallet',
  'Tạo mã giảm giá mới': 'Create New Voucher',
  'Tạo mã ưu đãi mới': 'Create New Discount Voucher',
  'Mã giảm giá (viết hoa liền nhau)': 'Voucher Code (uppercase)',
  'Tên chương trình ưu đãi': 'Promotion Program Name',
  'Hình thức giảm': 'Discount Type',
  'Theo phần trăm (%)': 'Percentage (%)',
  'Số tiền cố định (₫)': 'Fixed Amount (₫)',
  'Giảm tối đa (để trống nếu không giới hạn)': 'Max Discount (leave blank for unlimited)',
  'Ngày bắt đầu': 'Start Date',
  'Ngày kết thúc': 'End Date',
  'Tổng lượt sử dụng': 'Total Usage Limit',
  'Lưu mã giảm giá': 'Save Voucher',
  'Đang hiệu lực': 'Active',
  'Hết hạn': 'Expired',
  'Hiện chưa có mã giảm giá nào phù hợp với bộ lọc.': 'No vouchers currently match the selected filter.',
  'Xóa mã': 'Delete code',
  'Đã dùng': 'Used',
  'lượt': 'times',
  'Thống kê doanh thu': 'Revenue Statistics',
  'Theo dõi thu nhập từ nhận vẽ tranh kỹ thuật số và bán tranh qua các phiên đấu giá.': 'Track earnings from custom art commissions and art auctions.',
  'ngày qua': 'days ago',
  'Làm mới dữ liệu': 'Refresh data',
  'Thu nhập thực nhận': 'Net Income Received',
  'Đã khấu trừ phí nền tảng': 'After platform fee deduction',
  'Tổng doanh thu gộp': 'Total Gross Revenue',
  'Đơn hoàn tất': 'Completed Orders',
  'Hợp đồng và phiên đấu giá': 'Contracts and auctions',
  'Giá trị trung bình mỗi đơn': 'Average Order Value',
  'Trung bình trên đơn hàng': 'Average per order',
  'Biến động doanh thu theo thời gian': 'Revenue Trend Over Time',
  'Đường: thu nhập ròng · đưa chuột lên điểm để xem gộp/phí': 'Line: Net income · Hover data points for gross/fee',
  'Cơ cấu nguồn thu': 'Revenue Structure',
  'Vẽ tranh theo yêu cầu': 'Custom Art Commissions',
  'Đấu giá tác phẩm': 'Artwork Auctions',
  'Chưa có phân loại nguồn thu.': 'No revenue breakdown available.',
  'Lịch sử kết toán doanh thu định kỳ': 'Periodic Revenue Settlement History',
  'Chưa có bản ghi kết toán nào.': 'No settlement records found.',
  'Ngày kết toán': 'Settlement Date',
  'Phạm vi': 'Scope',
  'Phí sàn': 'Platform Fee',
  'Thực nhận': 'Net Received',
  'Số đơn': 'Order Count',
  'Doanh thu tác giả': 'Creator Revenue',

  // Creator & Studio
  'Tổng quan xưởng vẽ': 'Studio Overview',
  'Yêu cầu mới': 'Incoming Requests',
  'Danh sách chờ': 'Waitlist',
  'Doanh thu & Rút tiền': 'Revenue & Payout',
  'Tổng quan doanh thu': 'Revenue Overview',
  'Yêu cầu rút tiền': 'Withdrawal Request',
  'Khu vực làm việc': 'Workstation',
  'Bộ sưu tập tác phẩm': 'Artworks Portfolio',
  'Bảng giá & Dịch vụ': 'Rate Card & Services',
  'Điều khoản & Bản quyền': 'Terms & Licensing',
  'Tự động phản hồi': 'Auto-reply',
  'Tài nguyên & Presets': 'Asset & Presets',
  'Tổng doanh thu tích lũy': 'Total Cumulative Revenue',
  'Doanh thu tháng này': 'This Month Revenue',
  'Đang chờ quyết toán': 'Pending Settlement',
  'Đã rút về ngân hàng': 'Total Withdrawn',

  // Auctions & Workroom
  'Đấu giá nghệ thuật': 'Art Auctions',
  'Phiên đấu giá đang diễn ra': 'Live Auctions',
  'Đặt giá ngay': 'Place Bid Now',
  'Giá hiện tại': 'Current Price',
  'Thời gian còn lại': 'Time Remaining',
  'Lịch sử đặt giá': 'Bid History',
  'Đặt giá cao nhất': 'Highest Bid',
  'Phòng làm việc': 'Workroom',
  'Tiến độ dự án': 'Project Progress',
  'Gửi tin nhắn...': 'Type a message...',
  'Tải bản thảo': 'Upload Sketch/Draft',
  'Yêu cầu chỉnh sửa': 'Request Revision',
  'Nghiệm thu & Bàn giao': 'Approve & Deliver',
  'Trợ lý AI': 'AI Assistant',

  // Header, Search, Navigation
  'Đơn vẽ của tôi': 'My Commissions',
  'Đấu giá & Mua bán': 'Auctions & Trade',
  'Mã giảm giá': 'My Vouchers',
  'Không gian khách hàng': 'Client Workspace',
  'Tìm tác phẩm': 'Search Artworks',
  'Nhập tên tranh hoặc tác giả...': 'Enter artwork title or artist name...',
  'Tranh kỹ thuật số': 'Digital Art',
  'Concept art': 'Concept Art',
  'Phong cảnh': 'Landscape',
  'Đăng xuất': 'Sign Out',
  'Đăng nhập': 'Sign In',
  'Chế độ khách hàng': 'Client Mode',
  'Creator Studio': 'Creator Studio',
  'Bảng điều khiển họa sĩ': 'Creator Dashboard',
  'Cài đặt tài khoản': 'Account Settings',

  // Profile Settings page (Settings → Profile / Security / Delete Account)
  'Cài đặt hồ sơ': 'Profile Settings',
  'Xem hồ sơ công khai': 'View Public Profile',
  'Hồ sơ': 'Profile',
  'Tài khoản & Bảo mật': 'Account & Security',
  'Mật khẩu': 'Password',
  'Thêm': 'Add',
  'Xác nhận': 'Confirm',
  'Đang lưu...': 'Saving...',
  'Đang tải...': 'Loading...',

  // Profile tab
  'Tên hiển thị phải từ 2-50 ký tự.': 'Display name must be 2-50 characters.',
  'Giới thiệu bản thân tối đa 1000 ký tự.': 'Bio must be at most 1000 characters.',
  'Chỉ nhận tệp JPG, PNG hoặc WebP.': 'Only JPG, PNG or WebP files are accepted.',
  'Dung lượng ảnh tối đa 5MB.': 'Image size must not exceed 5MB.',
  'Không thể tải ảnh lên.': 'Failed to upload image.',
  'Đã lưu thay đổi hồ sơ.': 'Profile changes saved.',
  'Không thể lưu hồ sơ.': 'Failed to save profile.',
  'Bấm để tải ảnh lên': 'Click to upload image',
  'Chỉnh sửa vùng cắt': 'Edit crop area',
  'Xóa ảnh, quay về mặc định': 'Remove image, revert to default',
  'Chọn ảnh khác': 'Choose another image',
  'Ảnh đại diện (Avatar)': 'Profile Picture (Avatar)',
  'Ảnh bìa': 'Cover Image (Cover Art)',
  'Tên hiển thị': 'Display Name',
  'Tên hiển thị của bạn': 'Your display name',
  'Giới thiệu bản thân (Bio)': 'About You (Bio)',
  'Vài dòng giới thiệu về bạn...': 'A few lines about yourself...',
  '+ Thêm link khác': '+ Add another link',
  'Hồ sơ công khai (hiện trên trang profile)': 'Public Profile (shown on your profile page)',
  'Phong cách / Thể loại quan tâm': 'Style / Interests',
  'Tự thêm phong cách khác...': 'Add your own style...',
  'Quốc gia': 'Country',
  '(để trống nếu không muốn hiển thị)': '(leave blank to hide)',
  'vd: Việt Nam': 'e.g. Vietnam',
  'Múi giờ': 'Timezone',
  'vd: GMT+7': 'e.g. GMT+7',
  'Ngôn ngữ giao tiếp': 'Preferred Languages',
  'Lưu thay đổi': 'Save Changes',

  // Security tab — Username
  'Đổi Username': 'Change Username',
  'Vui lòng nhập username.': 'Please enter a username.',
  'Username chỉ gồm chữ, số, "." và "_", từ 3-30 ký tự.': 'Username can only contain letters, numbers, "." and "_", 3-30 characters.',
  'Đã lưu username.': 'Username saved.',
  'Không thể lưu username.': 'Failed to save username.',
  'vd: nguyenvanan': 'e.g. johndoe',
  'Username đã được đặt và không thể thay đổi.': 'Username has been set and cannot be changed.',
  'Username hiện tại:': 'Current username:',
  'Chưa đặt': 'Not set',
  'Vui lòng nhập mật khẩu hiện tại để xác nhận đổi username.': 'Please enter your current password to confirm username change.',
  'Lưu username': 'Save Username',

  // Security tab — Email
  'Đổi Email': 'Change Email',
  'Email hiện tại:': 'Current email:',
  'Vui lòng nhập email mới.': 'Please enter a new email.',
  'Email không đúng định dạng.': 'Invalid email format.',
  'Vui lòng nhập mã xác minh.': 'Please enter the verification code.',
  'Mã xác minh phải gồm 6 số.': 'Verification code must be 6 digits.',
  'Email mới': 'New email',
  'Gửi mã': 'Send Code',
  'Mã xác minh đã gửi tới': 'Verification code sent to',
  'Mã 6 số': '6-digit code',
  'Đã gửi mã xác minh tới email mới.': 'Verification code sent to the new email.',
  'Không thể gửi mã.': 'Failed to send code.',
  'Đã đổi email thành công.': 'Email changed successfully.',
  'Không thể xác nhận đổi email.': 'Failed to confirm email change.',

  // Security tab — Password
  'Đổi mật khẩu': 'Change Password',
  'Đặt mật khẩu': 'Set Password',
  'Tài khoản của bạn đang đăng nhập bằng Google, chưa có mật khẩu. Đặt mật khẩu để có thể đăng nhập bằng email/mật khẩu.':
    'Your account signs in with Google and has no password yet. Set a password to also sign in with email/password.',
  'Mật khẩu hiện tại': 'Current password',
  'Vui lòng nhập mật khẩu hiện tại.': 'Please enter your current password.',
  'Mật khẩu mới': 'New password',
  'Vui lòng nhập mật khẩu mới.': 'Please enter a new password.',
  'Mật khẩu mới phải từ 6 ký tự.': 'New password must be at least 6 characters.',
  'Xác nhận mật khẩu mới': 'Confirm new password',
  'Vui lòng xác nhận mật khẩu mới.': 'Please confirm the new password.',
  'Mật khẩu xác nhận không khớp.': 'Passwords do not match.',
  'Xác nhận mật khẩu không khớp.': 'Password confirmation does not match.',
  'Gửi mã xác minh': 'Send Verification Code',
  'Mã xác minh đã gửi tới email': 'Verification code sent to email',
  'Xác nhận đổi mật khẩu': 'Confirm Password Change',
  'Xác nhận đặt mật khẩu': 'Confirm Password Setup',
  'Đã gửi mã xác minh tới email của bạn.': 'Verification code sent to your email.',
  'Không thể gửi mã xác minh.': 'Failed to send verification code.',
  'Đã cập nhật mật khẩu. Các thiết bị khác đã bị đăng xuất.': 'Password updated. Other devices have been signed out.',
  'Không thể đổi mật khẩu.': 'Failed to change password.',
  'Vui lòng nhập mật khẩu.': 'Please enter your password.',

  // Security tab — Linked accounts & sessions
  'Tài khoản liên kết': 'Linked Accounts',
  'Gỡ liên kết': 'Unlink',
  'Chưa liên kết tài khoản nào.': 'No linked accounts yet.',
  'Liên kết Google': 'Link Google',
  'Không thể gỡ liên kết.': 'Failed to unlink account.',
  'Phiên đăng nhập': 'Login Sessions',
  'Đăng xuất tất cả thiết bị khác': 'Sign out all other devices',
  'Không có phiên nào.': 'No sessions found.',
  'Thiết bị không xác định': 'Unknown device',
  'Thiết bị này': 'This device',
  'IP không xác định': 'Unknown IP',
  '· Hoạt động lần cuối:': '· Last active:',
  'Đăng xuất thiết bị này': 'Sign out this device',
  'Đã đăng xuất thiết bị.': 'Device signed out.',
  'Không thể đăng xuất thiết bị.': 'Failed to sign out device.',
  'Không thể đăng xuất các thiết bị khác.': 'Failed to sign out other devices.',

  // Security tab — 2FA
  'Không thể bắt đầu thiết lập 2FA.': 'Failed to start 2FA setup.',
  'Vui lòng nhập mã xác minh từ ứng dụng.': 'Please enter the code from the app.',
  'Đã bật xác minh 2 bước.': 'Two-factor verification enabled.',
  'Mã xác minh không đúng.': 'Incorrect verification code.',
  'Đã tắt xác minh 2 bước.': 'Two-factor verification disabled.',
  'Không thể tắt 2FA.': 'Failed to disable 2FA.',
  'Xác minh 2 bước (2FA)': 'Two-Factor Verification (2FA)',
  'Đã bật': 'Enabled',
  'Bật xác minh 2 bước để tăng bảo mật — mỗi lần đăng nhập sẽ cần thêm mã từ ứng dụng xác thực (Google Authenticator, Authy...).':
    'Enable two-factor verification for extra security — each login will require an additional code from an authenticator app (Google Authenticator, Authy...).',
  'Bật 2FA': 'Enable 2FA',
  'Quét mã QR bằng ứng dụng xác thực, hoặc nhập khóa bí mật bên dưới nếu không quét được.':
    'Scan the QR code with your authenticator app, or enter the secret key below if you cannot scan it.',
  'QR xác thực 2FA': '2FA authenticator QR code',
  'Khóa bí mật': 'Secret Key',
  'Nhập mã 6 số từ ứng dụng': 'Enter the 6-digit code from the app',
  'Lưu lại 10 mã khôi phục này ở nơi an toàn — mỗi mã chỉ dùng được 1 lần để đăng nhập nếu bạn mất quyền truy cập ứng dụng xác thực. Mã sẽ KHÔNG hiện lại lần nào nữa.':
    'Save these 10 recovery codes somewhere safe — each one can only be used once to sign in if you lose access to your authenticator app. These codes will NOT be shown again.',
  'Tôi đã lưu lại': 'I have saved them',
  'Tắt 2FA': 'Disable 2FA',
  'Nhập mật khẩu để xác nhận tắt 2FA': 'Enter your password to confirm disabling 2FA',
  'Xác nhận tắt 2FA': 'Confirm Disabling 2FA',

  // Danger Zone tab
  'Vui lòng gõ "DELETE" để xác nhận.': 'Please type "DELETE" to confirm.',
  'Vui lòng gõ chính xác chữ "DELETE".': 'Please type "DELETE" exactly.',
  'Tài khoản đã được xóa.': 'Account has been deleted.',
  'Không thể xóa tài khoản.': 'Failed to delete account.',
  'Xóa tài khoản': 'Delete Account',
  'Hành động này sẽ xóa vĩnh viễn tài khoản của bạn và đăng xuất khỏi mọi thiết bị. Email đăng nhập sẽ được giải phóng để bạn có thể đăng ký lại sau này. Không thể thực hiện nếu bạn còn đơn đặt vẽ đang chạy, còn tiền trong ví, hoặc đang có tranh chấp chưa giải quyết.':
    'This action will permanently delete your account and sign you out of all devices. Your login email will be freed up so you can register again later. It cannot be done if you still have an active commission, funds in your wallet, or an unresolved dispute.',
  'Hành động này sẽ xóa vĩnh viễn tài khoản của bạn và đăng xuất khỏi mọi thiết bị. Email đăng nhập sẽ được giải phóng để bạn có thể đăng ký lại sau này. Không thể thực hiện nếu bạn còn đơn commission đang chạy, còn tiền trong ví, hoặc đang có tranh chấp chưa giải quyết.':
    'This action will permanently delete your account and sign you out of all devices. Your login email will be freed up so you can register again later. It cannot be done if you still have an active commission, funds in your wallet, or an unresolved dispute.',
  'Xác nhận xóa tài khoản': 'Confirm Account Deletion',
  'Nhập mật khẩu và gõ chữ': 'Enter your password and type',
  'để xác nhận. Hành động này không thể hoàn tác.': 'to confirm. This action cannot be undone.',
  'Gõ "DELETE" để xác nhận': 'Type "DELETE" to confirm',

  // Security tab — Change email re-authentication (password/2FA/reauth-code)
  'Tài khoản của bạn đăng nhập bằng Google, chưa có mật khẩu. Để đổi email, cần xác thực lại qua email hiện tại trước.':
    'Your account signs in with Google and has no password. To change your email, you must first re-verify via your current email.',
  'Gửi mã xác thực tới email hiện tại': 'Send verification code to current email',
  'Mã 2FA': '2FA code',
  'Mã xác thực đã gửi tới email hiện tại (': 'Verification code sent to your current email (',
  'Mã xác thực 6 số': '6-digit verification code',
  'Đã gửi mã xác thực tới email hiện tại.': 'Verification code sent to your current email.',
  'Không thể gửi mã xác thực.': 'Failed to send verification code.',
  'Vui lòng nhập mã 2FA.': 'Please enter the 2FA code.',
  'Vui lòng nhập mã xác thực đã gửi tới email hiện tại.': 'Please enter the verification code sent to your current email.',
  'Đã đổi email thành công. Các thiết bị khác đã bị đăng xuất.': 'Email changed successfully. Other devices have been signed out.',

  // Security tab — Username cooldown & live availability check
  'Username này đã có người dùng hoặc không thể sử dụng.': 'This username is taken or cannot be used.',
  'Bạn có thể đổi lại sau ngày': 'You can change it again on',
  'Xác nhận đổi username': 'Confirm Username Change',
  'Xác nhận đổi': 'Confirm Change',

  // Header user dropdown menu
  'Hồ sơ của tôi': 'My Profile',
  'Cài đặt': 'Settings',

  // Public client profile page (/clients/[id])
  'Độ uy tín': 'Reputation',
  'Bộ sưu tập': 'Collection',
  'Yêu thích': 'Favorites',
  'Không tìm thấy hồ sơ người dùng này.': 'This user profile could not be found.',
  'Đang tải hồ sơ...': 'Loading profile...',
  'Chỉnh sửa hồ sơ': 'Edit Profile',
  'Email đã xác thực': 'Email Verified',
  'Thông tin cơ bản': 'Basic Information',
  'Tham gia từ': 'Joined since',
  'Ngôn ngữ:': 'Languages:',
  'Đơn hoàn thành': 'Completed Orders',
  'Tranh chấp': 'Disputes',
  'đánh giá từ họa sĩ': 'reviews from Creator',
  'Chưa có đánh giá nào.': 'No reviews yet.',
  'Chưa có album công khai nào.': 'No public albums yet.',
  'tranh': 'artwork(s)',
  'Chưa thích tranh nào.': 'No favorited artworks yet.',

  // Artwork Detail — Commission Package & Copyright Sidebar
  'Chỉnh sửa gói': 'Edit Package',
  'Số giai đoạn bàn giao & giải ngân': 'Delivery & escrow milestone stages',
  'Số lần chỉnh sửa miễn phí mỗi mốc': 'Free revisions per milestone',
  'Định dạng tệp bàn giao theo thỏa thuận': 'Agreed deliverable file format',
  'Tệp theo yêu cầu': 'Custom deliverable files',
  'Họa sĩ đang tạm ngưng nhận đơn': 'Creator has paused new orders',
  'Gói này đã hết lượt': 'This package has no open slots',
  'Đặt vẽ gói này (∞ Không giới hạn)': 'Commission this package (∞ Unlimited)',
  'Đặt vẽ với họa sĩ này': 'Commission this artist',
  'Tác quyền:': 'Copyright:',
  'Sáng tác:': 'Created by:',
  'Sở hữu:': 'Owned by:',
  'Thẻ phân loại': 'Tags',
};

const dictionaryVieToEng: Record<string, string> = {};
const dictionaryEngToVie: Record<string, string> = {};
Object.values(dictionary).forEach(({ VIE, ENG }) => {
  if (VIE && ENG && VIE !== ENG) {
    dictionaryVieToEng[VIE] = ENG;
    dictionaryEngToVie[ENG] = VIE;
  }
});

const mergedTranslationMap: Record<string, string> = {
  ...dictionaryVieToEng,
  ...translationMap,
  ...extraVieToEngMap,
  ...artoraUiVieToEngMap,
  ...riskAuctionVieToEngMap,
};

// Case-insensitive lookup dictionaries built automatically
const lowerTranslationMap: Record<string, string> = {};
Object.entries(mergedTranslationMap).forEach(([k, v]) => {
  lowerTranslationMap[k.toLowerCase().trim()] = v;
});

const lowerEngToVieMap: Record<string, string> = {};
Object.entries(dictionaryEngToVie).forEach(([k, v]) => {
  lowerEngToVieMap[k.toLowerCase().trim()] = v;
});
Object.entries(engToVieMap).forEach(([k, v]) => {
  lowerEngToVieMap[k.toLowerCase().trim()] = v;
});

// Dynamic Regex Replacements for strings with numbers or dynamic parts
const regexReplacements: Array<{ pattern: RegExp; replacement: string }> = [

  // ===== Module dau gia: chuoi co gia tri dong (${...}) =====
  { pattern: /^Đặt giá ([\d.,]+.*)$/i, replacement: 'Place bid $1' },
  { pattern: /^Tối thiểu (.+)$/i, replacement: 'Minimum $1' },
  { pattern: /^Kích hoạt Auto-bid · Trần (.+)$/i, replacement: 'Activate auto-bid · Cap $1' },
  { pattern: /^Cập nhật Auto-bid · Trần (.+)$/i, replacement: 'Update auto-bid · Cap $1' },
  { pattern: /^Xác nhận mua ngay (.+)$/i, replacement: 'Confirm buy-now $1' },
  { pattern: /^Mua ngay với (.+)$/i, replacement: 'Buy now for $1' },
  { pattern: /^Mức giá đặt phải từ (.+) trở lên\.$/i, replacement: 'The bid must be at least $1.' },
  { pattern: /^Xem thêm lượt đặt giá cũ hơn \(còn (\d+)\)$/i, replacement: 'Load older bids ($1 remaining)' },
  { pattern: /^(.+)\s+lượt trả giá$/i, replacement: '$1 bids' },
  { pattern: /^(.+)\s+người theo dõi$/i, replacement: '$1 watchers' },
  { pattern: /^(.+)\s+đánh giá$/i, replacement: '$1 reviews' },
  { pattern: /^(.+)\s+phiên$/i, replacement: '$1 auctions' },
  { pattern: /^(\d+)\s+tệp tranh gốc$/i, replacement: '$1 original file(s)' },
  { pattern: /^Giá chốt: (.+)$/i, replacement: 'Final price: $1' },
  { pattern: /^(.+) \(giá chốt\)$/i, replacement: '$1 (final price)' },
  { pattern: /^MÃ CHỨNG CHỈ: (.+)$/i, replacement: 'CERTIFICATE ID: $1' },
  { pattern: /^Mức (\d+)$/i, replacement: 'Level $1' },
  { pattern: /^Bạn đang ở mức (.+)$/i, replacement: 'You are at level $1' },
  { pattern: /^Còn (\d+) phiên bán bị trừ thêm\.$/i, replacement: '$1 more sold session(s) are charged extra.' },
  { pattern: /^(\d+)\s+hồ sơ đã chạy xong$/i, replacement: '$1 completed case(s)' },
  { pattern: /^(\d+)\s+hồ sơ$/i, replacement: '$1 case(s)' },
  { pattern: /^· (.+) đã thu hồi\.$/i, replacement: '· $1 revoked.' },
  { pattern: /^— lý do: “(.+)”\.$/i, replacement: '— reason: “$1”.' },
  { pattern: /^Ghi chú của Ban quản trị: “(.+)”\.$/i, replacement: 'Platform note: “$1”.' },
  { pattern: /^Thêm ảnh \((\d+)\/(\d+)\)$/i, replacement: 'Add images ($1/$2)' },
  { pattern: /^Chỉ nhận thêm (.+) ảnh nữa \(tối đa (.+) ảnh\)\.$/i, replacement: 'You can add $1 more image(s) (max $2).' },
  { pattern: /^Chỉ được đính kèm tối đa (.+) ảnh bằng chứng\.$/i, replacement: 'Up to $1 evidence images can be attached.' },
  { pattern: /^Lý do tối đa (.+) ký tự\.$/i, replacement: 'The reason can be at most $1 characters.' },
  { pattern: /^Đã thu hồi án phạt L(.+) của (.+)\.$/i, replacement: 'Revoked the L$1 penalty of $2.' },
  { pattern: /^Khoá đăng bán tới (.+)$/i, replacement: 'Listing blocked until $1' },
  { pattern: /^Mở lại sau (.+)\.$/i, replacement: 'Reopened after $1.' },
  { pattern: /^Đã hết khoá bán \((.+)\)$/i, replacement: 'Listing block ended ($1)' },
  { pattern: /^Đã gửi đánh giá (.+)\/5 sao cho người bán\. Cảm ơn bạn!$/i, replacement: 'Submitted a $1/5-star review for the seller. Thank you!' },
  { pattern: /^Bằng chứng khiếu nại #(\d+)$/i, replacement: 'Dispute evidence #$1' },
  { pattern: /^Bằng chứng (\d+)$/i, replacement: 'Evidence $1' },
  { pattern: /^Biên lai gửi hàng — (.+)$/i, replacement: 'Shipping receipt — $1' },
  { pattern: /^Ảnh kiện hàng đóng gói — (.+)$/i, replacement: 'Packed parcel photo — $1' },
  { pattern: /^Top (\d+) · (.+) · (\d+) lượt$/i, replacement: 'Top $1 · $2 · $3 bids' },
  { pattern: /^Đã chốt phiên thành công! Giá cuối: (.+)\. Tác quyền đã được chuyển giao\.$/i, replacement: 'Auction settled! Final price: $1. Ownership has been transferred.' },
  { pattern: /^Không thể chuyển sang nhận tranh điện tử: (.+)$/i, replacement: 'Could not switch to digital delivery: $1' },
  { pattern: /^Không thể tải chứng nhận số: (.+)$/i, replacement: 'Could not load the digital certificate: $1' },
  { pattern: /^Không thể tải tệp gốc: (.+)\. Nếu bạn vừa thắng phiên, vui lòng đợi 1–2 phút để hệ thống hoàn tất giải ngân hợp đồng\.$/i, replacement: 'Could not download the original file: $1. If you just won the auction, please wait 1-2 minutes for the escrow release to finish.' },
  { pattern: /^Phiên đã được tự động gia hạn kết thúc tới (.+)$/i, replacement: 'The auction was auto-extended to $1' },
  { pattern: /^· Phí sàn: (.+) \(trên tổng (.+)\)$/i, replacement: '· Platform fee: $1 (of $2)' },
  { pattern: /^· Phí sàn: (.+)$/i, replacement: '· Platform fee: $1' },
  { pattern: /^Còn lại (.+)$/i, replacement: 'Remaining $1' },
  // Profile Settings page (Settings → Profile / Security)
  { pattern: /^Mã xác thực đã gửi tới email hiện tại \((.*)\)\.$/i, replacement: 'Verification code sent to your current email ($1).' },
  { pattern: /^Mã xác minh đã gửi tới email (.+)\.$/i, replacement: 'Verification code sent to email $1.' },
  { pattern: /^Mã xác minh đã gửi tới (.+)\.$/i, replacement: 'Verification code sent to $1.' },
  { pattern: /^IP không xác định · Hoạt động lần cuối: (.+)$/i, replacement: 'Unknown IP · Last active: $1' },
  { pattern: /^(.+) · Hoạt động lần cuối: (.+)$/i, replacement: '$1 · Last active: $2' },
  { pattern: /^Đã gỡ liên kết (.+)\.$/i, replacement: 'Unlinked $1.' },
  { pattern: /^Đã đăng xuất (\d+) thiết bị khác\.$/i, replacement: 'Signed out $1 other device(s).' },
  { pattern: /^Xóa tag (.+)$/i, replacement: 'Remove tag $1' },
  { pattern: /^Cập nhật (.+)$/i, replacement: 'Updated $1' },
  { pattern: /^Khách hàng (\d+)$/i, replacement: 'Client $1' },
  { pattern: /^Bình luận \((\d+)\)$/i, replacement: 'Comments ($1)' },
  { pattern: /^Đã dùng: (.+) lượt$/i, replacement: 'Used: $1 times' },
  { pattern: /^Hạn dùng: (.+)$/i, replacement: 'Expires: $1' },
  { pattern: /^Ghi chú: (.+)$/i, replacement: 'Note: $1' },
  { pattern: /^Bước: \+(.+)$/i, replacement: 'Bid step: +$1' },
  { pattern: /^Giá hiện tại: (.+)$/i, replacement: 'Current price: $1' },
  { pattern: /^Giá hợp đồng: (.+)$/i, replacement: 'Contract price: $1' },
  { pattern: /^Giá mốc: (.+)$/i, replacement: 'Milestone price: $1' },
  { pattern: /^Đơn vị tiền tệ: (.+)$/i, replacement: 'Currency: $1' },
  { pattern: /^Số dư khả dụng: (.+)$/i, replacement: 'Available balance: $1' },
  { pattern: /^Cần nạp thêm (.+)$/i, replacement: 'Additional deposit required: $1' },
  { pattern: /^Đơn tối thiểu: (.+)$/i, replacement: 'Minimum order: $1' },
  { pattern: /^Tối thiểu: (.+)$/i, replacement: 'Minimum: $1' },
  { pattern: /^Trần (.+)$/i, replacement: 'Cap $1' },
  { pattern: /^Mốc #(\d+): (.+)$/i, replacement: 'Milestone #$1: $2' },
  { pattern: /^Đang chờ bản phác thảo Mốc #(\d+)$/i, replacement: 'Waiting for milestone #$1 sketch' },
  { pattern: /^Đánh giá (\d+) sao của bạn đã được xuất bản trên trang cá nhân của (.+)\.$/i, replacement: 'Your $1-star review has been published on $2’s profile.' },
  { pattern: /^Nạp tiền ký quỹ bảo đảm đơn hàng \((.+)\)$/i, replacement: 'Fund escrow for this order ($1)' },
  { pattern: /^MÃ ĐƠN HÀNG: #CMD-(.+)$/i, replacement: 'ORDER ID: #CMD-$1' },
  { pattern: /^Mức giảm \((%|₫)\)$/i, replacement: 'Discount ($1)' },
  { pattern: /^Phong cách: (.+)$/i, replacement: 'Style: $1' },
  { pattern: /^Đặt vẽ với (.+)$/i, replacement: 'Commission for $1' },
  { pattern: /^× (.+)$/i, replacement: '× $1' },
  { pattern: /^0 tác phẩm · Công khai$/i, replacement: '0 artworks · Public' },
  { pattern: /^0 tác phẩm · Riêng tư$/i, replacement: '0 artworks · Private' },
  { pattern: /^bởi (.+)$/i, replacement: 'by $1' },
  { pattern: /^Vinh danh mùa (\d+)$/i, replacement: 'Season $1 Honorees' },
  { pattern: /^(\d+)\s+tác phẩm phù hợp$/i, replacement: '$1 matching artworks' },
  { pattern: /^(\d+)\s+tác phẩm$/i, replacement: '$1 artworks' },
  { pattern: /^(\d+)\s+album$/i, replacement: '$1 albums' },
  { pattern: /^(\d+)\s+kết quả tương đồng$/i, replacement: '$1 matching results' },
  { pattern: /^(\d+)\s+kết quả$/i, replacement: '$1 results' },
  { pattern: /^(\d+)\s+yêu cầu$/i, replacement: '$1 requests' },
  { pattern: /^(\d+)\s+đơn hàng$/i, replacement: '$1 orders' },
  { pattern: /^(\d+)\s+đơn vẽ$/i, replacement: '$1 commissions' },
  { pattern: /^(\d+)\s+ngày$/i, replacement: '$1 days' },
  { pattern: /^(\d+)\s+giờ$/i, replacement: '$1 hours' },
  { pattern: /^(\d+)\s+phút$/i, replacement: '$1 minutes' },
  { pattern: /^(\d+)\s+giây$/i, replacement: '$1 seconds' },

  // Artwork Detail dynamic package labels
  { pattern: /^Từ ([\d.,]+.*)$/i, replacement: 'From $1' },
  { pattern: /^(\d+)\s+cột mốc$/i, replacement: '$1 milestones' },
  { pattern: /^(\d+)\s+lần sửa$/i, replacement: '$1 revisions' },
  { pattern: /^Đặt vẽ gói này \((\d+)\/(\d+) slot\)$/i, replacement: 'Commission this package ($1/$2 slots)' },
  { pattern: /^Thuộc về (.+)$/i, replacement: 'Owned by $1' },
  { pattern: /^Tranh mẫu gói (.+)$/i, replacement: 'Sample for $1' },
];

function translateString(text: string): string {
  if (!text) return text;
  const trimmed = text.trim();
  if (!trimmed) return text;
  const normalized = trimmed.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');

  // Direct match
  const direct = mergedTranslationMap[trimmed] ?? mergedTranslationMap[normalized];
  if (direct) {
    return text.replace(trimmed, direct);
  }

  // Câu do backend sinh ra (bằng chứng, tóm tắt, thông báo có số liệu): tra từ điển không bao giờ
  // khớp vì mỗi câu có số/tên khác nhau, nên phải dịch theo mẫu TRƯỚC khi thử regex chung.
  const sentence = translateRiskSentence(normalized);
  if (sentence) {
    return text.replace(trimmed, sentence);
  }

  // Case-insensitive match
  const lower = normalized.toLowerCase();
  if (lowerTranslationMap[lower]) {
    return text.replace(trimmed, lowerTranslationMap[lower]);
  }

  // Dynamic regex match
  for (const { pattern, replacement } of [...regexReplacements, ...artoraUiVieToEngRegex, ...extraVieToEngRegex]) {
    if (pattern.test(normalized)) {
      return text.replace(trimmed, normalized.replace(pattern, replacement));
    }
  }

  // Workroom chat notification body: "<sender> trong “<title>”: <preview>"
  const workroomNotifMatch = normalized.match(/^(.+?)\s+trong\s+[“"](.+?)[”"]:\s*(.+)$/i);
  if (workroomNotifMatch) {
    const [, sender, roomTitle, preview] = workroomNotifMatch;
    return text.replace(trimmed, `${sender} in “${roomTitle}”: ${translateString(preview)}`);
  }

  return text;
}

function translateToVie(text: string): string {
  if (!text) return text;
  const trimmed = text.trim();
  if (!trimmed) return text;
  const normalized = trimmed.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');

  const direct = engToVieMap[trimmed] ?? engToVieMap[normalized] ?? dictionaryEngToVie[trimmed] ?? dictionaryEngToVie[normalized];
  if (direct) {
    return text.replace(trimmed, direct);
  }

  const lower = normalized.toLowerCase();
  if (lowerEngToVieMap[lower]) {
    return text.replace(trimmed, lowerEngToVieMap[lower]);
  }

  for (const { pattern, replacement } of engToVieRegex) {
    if (pattern.test(normalized)) {
      return text.replace(trimmed, normalized.replace(pattern, replacement));
    }
  }

  return text;
}

interface LanguageContextType {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: (text: string) => string;
}

const LanguageContext = createContext<LanguageContextType>({
  lang: 'VIE',
  setLang: () => {},
  toggleLang: () => {},
  t: (text: string) => text,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>('VIE');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    void Promise.resolve().then(() => {
      const saved = localStorage.getItem('app-lang') as Language | null;
      if (saved === 'VIE' || saved === 'ENG') {
        setLangState(saved);
        document.documentElement.lang = saved === 'VIE' ? 'vi' : 'en';
      }
      const switched = sessionStorage.getItem('app-lang-toast') as Language | null;
      if (switched) {
        sessionStorage.removeItem('app-lang-toast');
        toast.success(switched === 'VIE' ? 'Đã chuyển sang Tiếng Việt' : 'Switched to English');
      }
    });
    // Wait until initial React SSR hydration commits before mutating DOM text nodes.
    const rafId = window.requestAnimationFrame(() => {
      setHydrated(true);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Bidirectional DOM Auto-Translator effect whenever language is active (post-hydration)
  useEffect(() => {
    if (!hydrated) return;
    const transform = lang === 'ENG' ? translateString : translateToVie;
    const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE']);

    function shouldSkipElement(el: HTMLElement | null): boolean {
      let cur: HTMLElement | null = el;
      while (cur && cur !== document.body) {
        if (SKIP_TAGS.has(cur.tagName) || cur.getAttribute('data-no-translate') === 'true') {
          return true;
        }
        cur = cur.parentElement;
      }
      return false;
    }

    function translateNode(node: Node) {
      if (node.nodeType === Node.TEXT_NODE) {
        const parent = node.parentElement;
        if (parent && (parent.tagName === 'TEXTAREA' || shouldSkipElement(parent))) return;
        const val = node.nodeValue;
        if (val) {
          const translated = transform(val);
          if (translated !== val) {
            node.nodeValue = translated;
          }
        }
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as HTMLElement;
        if (shouldSkipElement(el)) return;
        for (const attribute of ['placeholder', 'title', 'aria-label', 'alt']) {
          const value = el.getAttribute(attribute);
          if (value) {
            const translated = transform(value);
            if (translated !== value) el.setAttribute(attribute, translated);
          }
        }
        for (let i = 0; i < el.childNodes.length; i++) {
          translateNode(el.childNodes[i]);
        }
      }
    }

    // Translate current DOM
    translateNode(document.body);

    // Observe future DOM mutations (e.g. dynamic state changes or API loads)
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (let i = 0; i < mutation.addedNodes.length; i++) {
          translateNode(mutation.addedNodes[i]);
        }
        if (mutation.type === 'characterData' && mutation.target) {
          translateNode(mutation.target);
        }
        if (mutation.type === 'attributes' && mutation.target) {
          translateNode(mutation.target);
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['placeholder', 'title', 'aria-label', 'alt'],
    });

    return () => {
      observer.disconnect();
    };
  }, [lang, hydrated]);

  const setLang = (newLang: Language) => {
    if (newLang === lang) return;
    setLangState(newLang);
    localStorage.setItem('app-lang', newLang);
    document.documentElement.lang = newLang === 'VIE' ? 'vi' : 'en';
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('app-lang-toast', newLang);
      window.location.reload();
    }
  };

  const toggleLang = () => {
    const nextLang = lang === 'VIE' ? 'ENG' : 'VIE';
    setLang(nextLang);
  };

  const t = (text: string): string => {
    if (!text) return text;
    const entry = dictionary[text];
    if (entry) return entry[lang];
    return lang === 'ENG' ? translateString(text) : translateToVie(text);
  };

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

