'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import '@/styles/pages/guide.css';
import { useLanguage } from '@/context/language-context';
import {
  marketplaceService,
  type MarketplaceArtwork,
} from '@/features/marketplace/services/marketplace.service';

const FALLBACK_WALL = [
  {
    img: 'https://i.pinimg.com/736x/54/c5/de/54c5debf32bc555af824b22fa966629b.jpg',
    name: 'Ren MechWorks',
  },
  {
    img: 'https://i.pinimg.com/736x/43/a9/b6/43a9b6a81cb38d6dbaeff0a1d5205650.jpg',
    name: 'AnMei',
  },
  {
    img: 'https://i.pinimg.com/736x/4a/88/e4/4a88e4a844d9966307f5b2d84751471c.jpg',
    name: 'KAI Art Studio',
  },
  {
    img: 'https://i.pinimg.com/736x/7f/84/aa/7f84aa4a1be06d45315d937cf75eb927.jpg',
    name: 'Linh Nguyen (Aura)',
  },
  {
    img: 'https://i.pinimg.com/736x/40/eb/ad/40ebadf7b53d004319a19d8719bc7e17.jpg',
    name: 'Linh Nguyen (Aura)',
  },
  {
    img: 'https://i.pinimg.com/736x/60/53/d9/6053d97888975c122e5569fcda359d11.jpg',
    name: 'Linh Nguyen',
  },
];

const STEPS = [
  {
    n: 1,
    t: 'Gửi đề bài',
    d: 'Chọn họa sĩ phù hợp, mô tả ý tưởng, kích thước, hạn chót và phạm vi sử dụng.',
    stages: false,
  },
  {
    n: 2,
    t: 'Ký quỹ qua payOS',
    d: 'Chốt báo giá rồi chuyển tiền cọc bằng VietQR. Tiền được giữ trung gian, họa sĩ chưa nhận ngay.',
    stages: false,
  },
  {
    n: 3,
    t: 'Duyệt từng mốc',
    d: 'Xem WIP theo từng cột mốc trong phòng làm việc; số lần sửa miễn phí áp dụng theo bảng giá của họa sĩ.',
    stages: false,
  },
  {
    n: 4,
    t: 'Nhận tệp gốc',
    d: 'Hoàn tất 100% thì mở khóa tệp gốc PSD/PNG kèm dấu chìm bản quyền, tải lại được nhiều lần.',
    stages: false,
  },
];

const STEPS_EN = [
  {
    n: 1,
    t: 'Send a brief',
    d: 'Choose a matching illustrator, describe your concept, dimensions, deadline, and usage scope.',
    stages: false,
  },
  {
    n: 2,
    t: 'Escrow via payOS',
    d: 'Confirm the quote and deposit via VietQR. Funds are held safely in escrow until milestones are approved.',
    stages: false,
  },
  {
    n: 3,
    t: 'Approve milestones',
    d: 'Review WIPs per milestone in the workroom; free revisions apply according to the creator’s rate card.',
    stages: false,
  },
  {
    n: 4,
    t: 'Receive source files',
    d: 'Once 100% complete, unlock watermarked PSD/PNG source files with repeat download access.',
    stages: false,
  },
];

const OPS = [
  {
    k: 'Sàn tranh',
    t: 'Khám phá & Mua sẵn',
    img: 'https://i.pinimg.com/736x/4a/88/e4/4a88e4a844d9966307f5b2d84751471c.jpg',
    href: '/explore',
    cta: 'Vào sàn tranh',
    p: 'Tìm kiếm hàng trăm tác phẩm kỹ thuật số theo phong cách (2D Illustration, Anime, Chibi, VTuber) hoặc tải ảnh mẫu tương đồng. Thanh toán minh bạch để nhận gói quyền sử dụng và tải ngay tệp gốc PSD/PNG/CLIP độ phân giải cao.',
    chips: ['Bản quyền số & tệp gốc', 'Tải ngay'],
    stages: false,
  },
  {
    k: 'Phòng làm việc',
    t: 'Đặt vẽ & Ký quỹ',
    img: 'https://i.pinimg.com/736x/7f/84/aa/7f84aa4a1be06d45315d937cf75eb927.jpg',
    href: '/creators',
    cta: 'Tìm họa sĩ',
    p: 'Gửi đề bài chi tiết, chốt bảng giá và đặt cọc qua cổng payOS trung gian. Theo dõi tiến độ trực tiếp trong phòng làm việc theo từng cột mốc của họa sĩ; tiền chỉ được giải ngân sau khi bạn bấm xác nhận nghiệm thu từng mốc.',
    chips: ['Hoàn tiền nếu trễ hạn chót', 'Ký quỹ theo mốc'],
    stages: false,
  },
  {
    k: 'Đấu giá',
    t: 'Đấu giá thời gian thực',
    img: 'https://i.pinimg.com/736x/f5/c1/cf/f5c1cf0eeb80ff2cd6b758fe5338ef42.jpg',
    href: '/auctions',
    cta: 'Xem phiên đấu giá',
    p: 'Tham gia các phiên đấu giá tranh độc bản hoặc Adoptable diễn ra trực tiếp với độ trễ bằng không. Hệ thống hỗ trợ đặt giá (Bid), mua đứt (Buyout) tức thì và hoàn lại tiền cọc ngay lập tức nếu bạn bị vượt giá.',
    chips: ['Đặt giá tức thời & An toàn', 'Hoàn tiền tự động khi bị vượt giá'],
    stages: false,
  },
  {
    k: 'Sự kiện',
    t: 'Cuộc thi & Bình chọn',
    img: 'https://i.pinimg.com/736x/3e/f9/f9/3ef9f958ab2a6734663f1df5944d682b.jpg',
    href: '/events',
    cta: 'Xem cuộc thi',
    p: 'Tham gia các cuộc thi vẽ theo chủ đề do nền tảng tổ chức qua 4 chặng minh bạch: Nộp bài dự thi, Ban giám khảo chấm điểm, Cộng đồng bình chọn và Công bố bảng xếp hạng. Bảng điểm được niêm phong tới thời điểm công bố kết quả và hỗ trợ khiếu nại minh bạch.',
    chips: ['Chấm điểm & Bình chọn công khai', 'Cuộc thi 4 giai đoạn'],
    stages: false,
  },
  {
    k: 'Trao đổi tranh',
    t: 'Trao đổi 1-1 cho Họa sĩ',
    img: 'https://i.pinimg.com/736x/60/53/d9/6053d97888975c122e5569fcda359d11.jpg',
    href: '/creators',
    cta: 'Tìm bạn trao đổi',
    p: 'Các họa sĩ gửi đề nghị trao đổi tranh trực tiếp 1–1 kèm ảnh mẫu, thỏa thuận deadline và trao đổi trong phòng chat riêng. Hệ thống gắn watermark bản xem trước khi nộp bài; file gốc chỉ mở khóa đồng thời khi cả hai bên xác nhận nghiệm thu, kèm Admin phân xử nếu phát sinh tranh chấp.',
    chips: ['Mở khóa tệp gốc đồng thời', 'Bảo vệ bằng dấu chìm'],
    stages: false,
  },
  {
    k: 'Xưởng vẽ',
    t: 'Mở gian hàng & Nhận đơn',
    img: 'https://i.pinimg.com/736x/43/a9/b6/43a9b6a81cb38d6dbaeff0a1d5205650.jpg',
    href: '/register',
    cta: 'Mở gian hàng',
    p: 'Xây dựng hồ sơ họa sĩ chứng thực, thiết lập bảng giá đặt vẽ theo từng hạng mục (Rate Card) và chủ động kiểm soát lượt nhận đơn. Hệ thống bảo đảm 100% thù lao qua quỹ giữ tạm và hỗ trợ rút tiền 24/7 qua VietQR.',
    chips: ['Bảo hộ thu nhập & Tác quyền', 'Chi trả VietQR 24/7'],
    stages: false,
  },
];

const OPS_EN = [
  {
    k: 'Marketplace',
    t: 'Explore & Buy Ready-Made',
    img: 'https://i.pinimg.com/736x/4a/88/e4/4a88e4a844d9966307f5b2d84751471c.jpg',
    href: '/explore',
    cta: 'Open Marketplace',
    p: 'Browse hundreds of digital artworks by style (2D Illustration, Anime, Chibi, VTuber) or search by reference image. Pay transparently to receive usage rights and immediately download high-resolution PSD/PNG/CLIP source files.',
    chips: ['Digital license & source files', 'Instant download'],
    stages: false,
  },
  {
    k: 'Workroom',
    t: 'Commission & Escrow',
    img: 'https://i.pinimg.com/736x/7f/84/aa/7f84aa4a1be06d45315d937cf75eb927.jpg',
    href: '/creators',
    cta: 'Find Creators',
    p: 'Submit a detailed brief, lock in the rate card, and deposit through payOS escrow. Track live progress in the workroom by creator milestones; funds are released only after you approve each milestone.',
    chips: ['Refund if past deadline', 'Milestone escrow'],
    stages: false,
  },
  {
    k: 'Auctions',
    t: 'Real-Time Auctions',
    img: 'https://i.pinimg.com/736x/f5/c1/cf/f5c1cf0eeb80ff2cd6b758fe5338ef42.jpg',
    href: '/auctions',
    cta: 'View Auctions',
    p: 'Join live auctions for one-of-a-kind artworks and Adoptables with zero-latency updates. Supports instant bidding, Buyout, and automatic deposit refunds if you are outbid.',
    chips: ['Live bidding & safe', 'Auto refund when outbid'],
    stages: false,
  },
  {
    k: 'Events',
    t: 'Contests & Voting',
    img: 'https://i.pinimg.com/736x/3e/f9/f9/3ef9f958ab2a6734663f1df5944d682b.jpg',
    href: '/events',
    cta: 'View Contests',
    p: 'Compete in themed illustration contests across 4 transparent stages: Submission, Jury Scoring, Community Voting, and Results Announcement. Scorecards stay sealed until results are announced, with transparent dispute handling.',
    chips: ['Public voting & judging', '4-stage contest'],
    stages: false,
  },
  {
    k: 'Art Trade',
    t: '1-on-1 Creator Trade',
    img: 'https://i.pinimg.com/736x/60/53/d9/6053d97888975c122e5569fcda359d11.jpg',
    href: '/creators',
    cta: 'Find Trade Partners',
    p: 'Creators send direct 1-on-1 trade proposals with reference samples, agree on a deadline, and collaborate in a private trade room. Previews are watermarked; final source files unlock simultaneously only after both sides confirm, with Admin arbitration if disputes arise.',
    chips: ['Simultaneous file unlock', 'Watermark protection'],
    stages: false,
  },
  {
    k: 'Studio',
    t: 'Open Shop & Take Orders',
    img: 'https://i.pinimg.com/736x/43/a9/b6/43a9b6a81cb38d6dbaeff0a1d5205650.jpg',
    href: '/register',
    cta: 'Open Studio',
    p: 'Build a verified creator profile, configure your commission rate card, and control your open slots. Enjoy 100% escrow-backed payouts and 24/7 VietQR withdrawals.',
    chips: ['Payout & IP protection', '24/7 VietQR payouts'],
    stages: false,
  },
];

const QA = [
  {
    law: 'LUẬT SHTT 2022',
    q: 'Quyền tác giả và quyền sử dụng thương mại của tranh đặt vẽ được tính thế nào?',
    lead: 'Theo Luật Sở hữu trí tuệ sửa đổi 2022 và điều khoản họa sĩ trên DILLUSTRATION:',
    pts: [
      [
        'Quyền nhân thân (Quyền đứng tên)',
        'Luôn thuộc về Họa sĩ sáng tác tác phẩm gốc; Khách hàng cần ghi nhận tác quyền nếu điều khoản họa sĩ yêu cầu và không được tự ý xóa chữ ký hay mạo nhận là tác giả.',
      ],
      [
        'Quyền tài sản & Phạm vi sử dụng',
        'Khách hàng được cấp phép sử dụng đúng phạm vi Cá nhân hoặc Thương mại đã chọn trên đơn hàng (livestream, YouTube, ấn phẩm thương hiệu). Nghiêm cấm tự ý bán lại tệp hoặc chuyển nhượng cho bên thứ ba nếu chưa có thỏa thuận.',
      ],
    ],
  },
  {
    law: 'LUẬT BVNTD 19/2023',
    q: 'Tiền ký quỹ, khiếu nại và quy chế hủy đơn phòng làm việc hoạt động thế nào?',
    lead: 'Kết hợp nghĩa vụ theo Luật Bảo vệ quyền lợi người tiêu dùng số 19/2023/QH15 và Quy chế phòng làm việc do hai bên xác nhận:',
    pts: [
      [
        'Minh bạch giá & Tiếp nhận khiếu nại',
        'Hiển thị rõ tổng giá trị đơn và phần ký quỹ trước khi thanh toán (Điều 21). Hệ thống thông báo đã tiếp nhận phản ánh, khiếu nại trong 03 ngày làm việc (Điều 31 khoản 2) và hoàn phần ký quỹ chưa giải ngân khi có căn cứ vi phạm.',
      ],
      [
        'Quy chế vận hành riêng của phòng làm việc',
        'Đơn dưới 2.000.000đ ký quỹ 100%; từ 2.000.000đ trở lên ký quỹ theo từng mốc. Mỗi mốc hỗ trợ tối đa 3 lần chỉnh sửa miễn phí; quá 72 giờ sau khi nộp WIP nếu Khách hàng không phản hồi, hệ thống tự nghiệm thu theo quy chế hai bên đã đồng ý.',
      ],
    ],
  },
  {
    law: 'LUẬT GDĐT 20/2023',
    q: 'Biên bản bàn giao tệp gốc và dữ liệu phòng làm việc có giá trị đối soát không?',
    lead: 'Áp dụng Luật Giao dịch điện tử số 20/2023/QH15 (Điều 8–12, 34–38) về thông điệp dữ liệu & hợp đồng điện tử:',
    pts: [
      [
        'Giá trị chứng cứ điện tử',
        'Đề bài, điều khoản họa sĩ đóng băng tại thời điểm đặt đơn, bước tự tích xác nhận điều khoản, lịch sử trò chuyện và WIP đều được ghi nhận kèm dấu thời gian cố định làm căn cứ khi quản trị viên phân xử tranh chấp.',
      ],
      [
        'Bàn giao & Bảo vệ tệp gốc',
        'Tệp gửi qua khung chat chỉ để trao đổi; sản phẩm chính thức phải nộp qua chức năng bàn giao từng chặng. Khi hoàn tất 100%, liên kết tải file gốc có hiệu lực 15 phút (có thể tạo lại nhiều lần) và được bảo vệ bằng Forensic Watermark.',
      ],
    ],
  },
  {
    law: 'LUẬT TMĐT 122/2025',
    q: 'Quy chế Đấu giá, Trao đổi tranh & Sự kiện tuân thủ Luật Thương mại điện tử thế nào?',
    lead: 'Đối chiếu Luật Thương mại điện tử số 122/2025/QH15 (Điều 11, Điều 17 khoản 4) và Nghị định 248/2026/NĐ-CP:',
    pts: [
      [
        'Hệ thống khiếu nại trực tuyến & Định danh người bán',
        'Họa sĩ mở gian hàng được kiểm duyệt hồ sơ; người dùng có kênh gửi báo cáo sự cố và khiếu nại trực tuyến cho đơn hàng Workroom, Art Trade và Sự kiện để Admin giám sát xử lý.',
      ],
      [
        'Minh bạch Đấu giá, trao đổi tranh & Sự kiện',
        'Trong Đấu giá, tiền cọc được hoàn tức thì nếu bị vượt giá. Trong trao đổi tranh, bản xem trước gắn dấu chìm và tệp gốc chỉ mở khóa đồng thời khi cả hai họa sĩ cùng xác nhận. Trong Sự kiện sáng tác, điểm chấm Ban giám khảo được niêm phong cho tới ngày công bố.',
      ],
    ],
  },
  {
    law: 'LUẬT BVDLCN 91/2025',
    q: 'Dữ liệu cá nhân và thông tin thanh toán của người dùng được bảo vệ theo quy định nào?',
    lead: 'Áp dụng Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15, Nghị định 356/2025/NĐ-CP và Luật An ninh mạng 116/2025/QH15:',
    pts: [
      [
        'Thu thập theo sự đồng ý & Dữ liệu nhạy cảm',
        'Ô đồng ý không tích sẵn khi đăng ký; thông tin tài khoản ngân hàng/VietQR thuộc nhóm dữ liệu nhạy cảm và chỉ xử lý phục vụ ký quỹ/giải ngân payOS.',
      ],
      [
        'Quyền chủ thể & Thời hạn xử lý',
        'Người dùng có quyền xem, sửa hoặc vô hiệu hóa tài khoản và gửi yêu cầu cung cấp/rút đồng ý/xóa dữ liệu qua kênh hỗ trợ.',
      ],
    ],
  },
  {
    law: 'LUẬT AI 134/2025',
    q: 'Nền tảng quy định ra sao về minh bạch AI và chống dùng tranh đặt vẽ để huấn luyện AI?',
    lead: 'Phân biệt nghĩa vụ minh bạch theo Luật Trí tuệ nhân tạo số 134/2025/QH15 (NĐ 142/2026/NĐ-CP) và thỏa thuận hợp đồng của Họa sĩ:',
    pts: [
      [
        'Minh bạch & Gắn nhãn AI theo luật',
        'Tác phẩm đăng tải được kiểm duyệt quét nhận diện AI và gắn cờ minh bạch; khung chat trợ lý ghi rõ tên "Trợ lý AI Dillustration" để người dùng phân biệt với nhân viên/Admin thật.',
      ],
      [
        'Điều khoản hợp đồng riêng chống huấn luyện AI',
        'Theo điều khoản mặc định của Họa sĩ, Khách hàng và bên thứ ba không được đưa tác phẩm đặt vẽ, bản phác thảo WIP hoặc tệp gốc vào tập dữ liệu huấn luyện AI khi chưa có sự đồng ý bằng văn bản của Họa sĩ.',
      ],
    ],
  },
];

const QA_EN = [
  {
    law: 'IP LAW 2022',
    q: 'How are copyright and commercial usage rights handled for commissioned artworks?',
    lead: 'Under the amended Intellectual Property Law 2022 and creator terms on DILLUSTRATION:',
    pts: [
      [
        'Moral rights (Attribution)',
        'Always belong to the original Creator; Clients must credit the creator if required by the creator’s terms and may not remove signatures or claim authorship.',
      ],
      [
        'Economic rights & Usage scope',
        'Clients are licensed strictly for the Personal or Commercial scope selected on the order (livestream, YouTube, brand assets). Reselling or transferring files to third parties without agreement is prohibited.',
      ],
    ],
  },
  {
    law: 'CONSUMER LAW 19/2023',
    q: 'How do escrow, disputes, and workroom cancellation rules work?',
    lead: 'Combining obligations under Consumer Protection Law No. 19/2023/QH15 and the Workroom Policy agreed by both parties:',
    pts: [
      [
        'Price transparency & Dispute intake',
        'Displays the total order value and escrow amount clearly before payment (Art. 21). Acknowledges complaints/disputes within 3 business days (Art. 31.2) and refunds unreleased escrow when violations are substantiated.',
      ],
      [
        'Workroom operational policy',
        'Orders under 2,000,000 VND are escrowed 100%; orders from 2,000,000 VND are escrowed per milestone. Each milestone includes up to 3 free revisions; if the Client does not respond within 72 hours of a WIP submission, the milestone auto-accepts per the agreed policy.',
      ],
    ],
  },
  {
    law: 'E-TRANSACTIONS LAW 20/2023',
    q: 'Are original file handover records and workroom logs valid for dispute resolution?',
    lead: 'Under Electronic Transactions Law No. 20/2023/QH15 (Arts. 8–12, 34–38) on data messages and electronic contracts:',
    pts: [
      [
        'Evidentiary value',
        'The brief, frozen creator terms at order time, consent checkbox, chat history, and WIP submissions are all timestamped as evidence for admin dispute arbitration.',
      ],
      [
        'Handover & Source file protection',
        'Files sent in chat are for discussion only; official deliverables must be submitted through milestone handover. At 100% completion, source download links remain valid for 15 minutes (regenerable anytime) and are protected by Forensic Watermark.',
      ],
    ],
  },
  {
    law: 'E-COMMERCE LAW 122/2025',
    q: 'How do Auctions, Art Trades, and Events comply with E-Commerce regulations?',
    lead: 'Aligned with E-Commerce Law No. 122/2025/QH15 (Art. 11, Art. 17.4) and Decree 248/2026/ND-CP:',
    pts: [
      [
        'Online reporting & Seller verification',
        'Creator shops undergo profile moderation; users have direct channels to report issues and file disputes across Workroom, Art Trade, and Events for Admin oversight.',
      ],
      [
        'Transparent Auctions, Art Trades & Events',
        'In Auctions, deposits are refunded immediately when outbid. In Art Trades, previews are watermarked and source files unlock simultaneously only after both creators confirm. In Contests, jury scores remain sealed until announcement.',
      ],
    ],
  },
  {
    law: 'PERSONAL DATA LAW 91/2025',
    q: 'How are personal data and payment details protected?',
    lead: 'Under Personal Data Protection Law No. 91/2025/QH15, Decree 356/2025/ND-CP, and Cybersecurity Law 116/2025/QH15:',
    pts: [
      [
        'Consent-based collection & Sensitive data',
        'Consent checkboxes are never pre-checked on sign-up; bank/VietQR payout details are treated as sensitive data and used solely for payOS escrow and payouts.',
      ],
      [
        'Data subject rights',
        'Users can view, edit, or deactivate their account and request data export, consent withdrawal, or deletion through support channels.',
      ],
    ],
  },
  {
    law: 'AI LAW 134/2025',
    q: 'What are the platform rules on AI transparency and preventing AI training on commissions?',
    lead: 'Distinguishing statutory transparency under AI Law No. 134/2025/QH15 (Decree 142/2026/ND-CP) from Creator contract terms:',
    pts: [
      [
        'AI transparency & labeling',
        'Uploaded artworks undergo AI detection screening and transparent flagging; the assistant widget clearly identifies itself as "Dillustration AI Assistant" so users distinguish it from human staff/Admins.',
      ],
      [
        'Anti-AI-training contract clause',
        'Under default Creator terms, Clients and third parties may not feed commissioned artworks, WIP sketches, or source files into AI training datasets without the Creator’s written consent.',
      ],
    ],
  },
];

function ArrowIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

export function PlatformGuideScreen() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [flowIdx, setFlowIdx] = useState(0);
  const [openQa, setOpenQa] = useState<number | null>(0);
  const [artworks, setArtworks] = useState<MarketplaceArtwork[]>([]);

  useEffect(() => {
    marketplaceService
      .getArtworksPage({ page: 1, pageSize: 6 })
      .then((res) => {
        setArtworks(res.items.filter((a) => a.moderationStatus === 'Approved' && a.imageUrl).slice(0, 6));
      })
      .catch(() => undefined);
  }, []);

  const wallItems =
    artworks.length >= 6
      ? artworks.map((a) => ({
          img: a.thumbnailUrl || a.imageUrl,
          name: a.creatorName || a.title,
        }))
      : FALLBACK_WALL;

  const stepsList = isVie ? STEPS : STEPS_EN;
  const opsList = isVie ? OPS : OPS_EN;
  const qaList = isVie ? QA : QA_EN;
  const activeFlow = opsList[flowIdx];

  return (
    <div className="pg-guide">
      <header className="gh">
        <span className="blob b1" />
        <span className="blob b2" />
        <span className="blob b3" />
        <div className="container">
          <div>
            <span className="tag intro" style={{ ['--d' as string]: 80 }}>
              {isVie ? 'Sàn đặt vẽ & Đấu giá tranh số' : 'Digital Art Commission & Auction Platform'}
            </span>
            <h1 className="intro" style={{ ['--d' as string]: 200 }}>
              <span>{isVie ? 'Mỗi đơn vẽ,' : 'Every commission,'}</span>
              <br />
              <span className="u">{isVie ? 'an toàn' : 'safe'}</span>{' '}
              <span>{isVie ? 'từng chặng' : 'at every stage'}</span>
            </h1>
            <p className="sub intro" style={{ ['--d' as string]: 340 }}>
              {isVie
                ? 'Nơi bạn kết nối trực tiếp với các họa sĩ vẽ tranh kỹ thuật số (2D Illustration, Anime, Chibi, VTuber) và giao dịch an toàn theo từng chặng minh bạch.'
                : 'Connect directly with digital illustrators (2D Illustration, Anime, Chibi, VTuber) and transact safely through transparent milestone stages.'}
            </p>
            <div className="acts intro" style={{ ['--d' as string]: 460 }}>
              <Link className="btn" href="/creators">
                <span>{isVie ? 'Khám phá họa sĩ' : 'Explore creators'}</span> <ArrowIcon />
              </Link>
              <Link className="btn outline" href="/auctions">
                {isVie ? 'Xem các phiên đấu giá' : 'View auctions'}
              </Link>
            </div>
            <div className="trust intro" style={{ ['--d' as string]: 560 }}>
              <div>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
                  <path d="M9 12l2 2 4-4" />
                </svg>
                <span>{isVie ? 'Ký quỹ qua payOS' : 'Escrow via payOS'}</span>
              </div>
              <div>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path d="M4 7h16M4 12h10M4 17h7" />
                </svg>
                <span>{isVie ? 'Duyệt theo từng mốc' : 'Milestone approvals'}</span>
              </div>
              <div>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <rect x="4" y="10" width="16" height="11" rx="2" />
                  <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                </svg>
                <span>{isVie ? 'Bảo vệ tệp gốc' : 'Source file protection'}</span>
              </div>
            </div>
          </div>

          <div className="wall intro" style={{ ['--d' as string]: 300 }} id="wall">
            {wallItems.map((item, i) => (
              <figure key={i} className={`pc p${i + 1}`}>
                <img src={item.img} alt={item.name} />
                <i>{item.name}</i>
              </figure>
            ))}
          </div>
        </div>
      </header>

      <div className="container">
        <div className="pledge reveal">
          <div>
            <span className="tag">{isVie ? 'Lời nhắn bảo chứng' : 'Escrow Guarantee'}</span>
            <h3>{isVie ? 'Ký quỹ từng chặng qua payOS' : 'Milestone escrow via payOS'}</h3>
            <p>
              {isVie
                ? 'Tiền cọc được hệ thống lưu giữ trung gian an toàn. Bạn duyệt từng chặng thì hệ thống mới giải ngân cho họa sĩ.'
                : 'Your deposit is held securely in escrow. Funds are released to the creator only as you approve each milestone.'}
            </p>
          </div>
          <div>
            <b>100%</b>
            <span className="k">{isVie ? 'Ký quỹ qua payOS (VietQR)' : 'Escrow via payOS (VietQR)'}</span>
          </div>
          <div>
            <b>{isVie ? 'Theo mốc' : 'Milestones'}</b>
            <span className="k">{isVie ? 'Giải ngân theo từng chặng được duyệt' : 'Payouts released per approved stage'}</span>
          </div>
          <div>
            <b>1/1</b>
            <span className="k">{isVie ? 'Phòng làm việc bảo vệ bản quyền & tệp gốc' : 'Dedicated workroom protecting IP & source files'}</span>
          </div>
        </div>

        <div className="shead">
          <span className="tag reveal">{isVie ? 'Đặt vẽ hoạt động thế nào' : 'How commissioning works'}</span>
          <h2 className="reveal">{isVie ? 'Bốn bước từ đề bài tới tệp gốc' : 'Four steps from brief to source files'}</h2>
          <p className="reveal">
            {isVie
              ? 'Mọi bước đều được ghi nhận trong phòng làm việc, để cả hai bên luôn biết tiền và tác phẩm đang ở đâu.'
              : 'Every step is tracked in the workroom so both sides always know where funds and deliverables stand.'}
          </p>
        </div>

        <div className="steps" id="steps">
          {stepsList.map((s) => (
            <div className="step reveal" key={s.n}>
              <h4>
                <b>{s.n}.</b> {s.t}
              </h4>
              <p>{s.d}</p>
              {s.stages && (
                <div className="pc3">
                  <span>30%</span>
                  <span>30%</span>
                  <span>40%</span>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="shead">
          <span className="tag reveal">{isVie ? 'Những thao tác bạn có thể thực hiện' : 'What you can do here'}</span>
          <h2 className="reveal">
            <span className="l1">{isVie ? 'Sáu luồng nghiệp vụ cốt lõi, minh bạch' : 'Six core workflows, transparent'}</span>
            <br />
            {isVie ? 'từ bước đầu tiên' : 'from step one'}
          </h2>
          <p className="reveal">{isVie ? 'Chọn một luồng để xem cách hoạt động.' : 'Select a workflow to see how it works.'}</p>
        </div>

        <div className="flows reveal">
          <div className="flist" id="flist" role="tablist">
            {opsList.map((o, i) => (
              <button
                key={o.t}
                type="button"
                className={`fl${i === flowIdx ? ' on' : ''}`}
                role="tab"
                onClick={() => setFlowIdx(i)}
              >
                <span className="no">0{i + 1}</span>
                <span>
                  <b>{o.t}</b>
                  <small>{o.k}</small>
                </span>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M6 3l5 5-5 5" />
                </svg>
              </button>
            ))}
          </div>

          <div className="fpanel" id="fpanel">
            <div className="fimg">
              <img className="fade-img in" src={activeFlow.img} alt={activeFlow.t} />
              <span className="k">
                {isVie ? 'Thao tác' : 'Flow'} 0{flowIdx + 1} · {activeFlow.k}
              </span>
              <span className="n">0{flowIdx + 1}</span>
            </div>
            <div className="fb">
              <h3>{activeFlow.t}</h3>
              <p>{activeFlow.p}</p>
              {activeFlow.stages && (
                <div className="stg">
                  <div>
                    <b>30%</b>
                    <span>{isVie ? '1 · Phác thảo' : '1 · Sketch'}</span>
                  </div>
                  <div>
                    <b>30%</b>
                    <span>{isVie ? '2 · Nét viền' : '2 · Lineart'}</span>
                  </div>
                  <div>
                    <b>40%</b>
                    <span>{isVie ? '3 · Lên màu' : '3 · Coloring'}</span>
                  </div>
                </div>
              )}
              <div className="row">
                <div className="mini-chips">
                  {activeFlow.chips.map((c) => (
                    <span key={c}>{c}</span>
                  ))}
                </div>
                <Link className="btn" href={activeFlow.href}>
                  {activeFlow.cta} <ArrowIcon />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      <section className="faq-sec">
        <div className="container faq-wrap">
          <div>
            <span className="tag reveal">{isVie ? 'Câu hỏi thường gặp & Bảo hộ pháp lý' : 'FAQ & Legal Protection'}</span>
            <h2 className="reveal">
              {isVie ? (
                <>Quy chế rõ ràng, quyền lợi <em className="acc">được bảo hộ</em></>
              ) : (
                <>Clear rules, your rights <em className="acc">protected</em></>
              )}
            </h2>
            <p className="lead reveal">
              {isVie
                ? 'Tổng hợp quy chế vận hành phòng làm việc và các căn cứ pháp luật Việt Nam về sở hữu trí tuệ, bảo vệ người tiêu dùng, giao dịch điện tử, thương mại điện tử, dữ liệu cá nhân và minh bạch AI.'
                : 'A summary of workroom operating policies and Vietnamese legal foundations covering IP, consumer protection, e-transactions, e-commerce, personal data, and AI transparency.'}
            </p>
          </div>

          <div className="qa" id="qa">
            {qaList.map((item, i) => (
              <details
                key={item.law}
                className="reveal"
                open={openQa === i}
                onToggle={(e) => {
                  const isOpen = (e.currentTarget as HTMLDetailsElement).open;
                  if (isOpen) setOpenQa(i);
                }}
              >
                <summary>
                  <div>
                    <small>{item.law}</small>
                    <b>{item.q}</b>
                  </div>
                  <i />
                </summary>
                <div className="ans">
                  <p>{item.lead}</p>
                  {item.pts.map(([h, t]) => (
                    <p key={h}>
                      <b>{h}:</b> {t}
                    </p>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>

      <div className="container">
        <section className="about-p">
          <div className="panel reveal">
            <span className="tag">{isVie ? 'Về nền tảng & hỗ trợ · VN 2026' : 'About & Support · VN 2026'}</span>
            <p style={{ marginTop: 16, fontSize: 17 }}>
              {isVie
                ? 'DILLUSTRATION là nền tảng kết nối họa sĩ và khách hàng vẽ tranh kỹ thuật số tại Việt Nam, chuẩn hóa quy trình đặt vẽ, đấu giá và bàn giao bản quyền.'
                : 'DILLUSTRATION connects digital illustrators and clients in Vietnam, standardizing commissioning, auctions, and licensed file delivery.'}
            </p>
            <ul>
              <li>{isVie ? 'Thanh toán & Ký quỹ: payOS (VietQR 24/7) • Giải ngân theo từng mốc' : 'Payments & Escrow: payOS (VietQR 24/7) • Milestone-based payouts'}</li>
              <li>{isVie ? 'Kênh liên lạc: Gửi hỗ trợ / báo lỗi qua trợ lý ở góc phải màn hình' : 'Support channel: Send support requests or bug reports via the assistant at the bottom right'}</li>
              <li>{isVie ? 'Dữ liệu cá nhân: Chính sách bảo mật' : 'Personal data: Privacy Policy'}</li>
              <li>{isVie ? 'Đơn vị vận hành: DILLUSTRATION Team' : 'Operated by: DILLUSTRATION Team'}</li>
            </ul>
          </div>
          <div className="cta reveal hov">
            <div>
              <span className="tag" style={{ color: '#f6c9bd' }}>
                {isVie ? 'Bạn là họa sĩ?' : 'Are you a creator?'}
              </span>
              <h3 style={{ marginTop: 14 }}>{isVie ? 'Mở gian hàng, nhận đơn đầu tiên' : 'Open your shop, get your first order'}</h3>
            </div>
            <Link className="btn light" href="/register">
              {isVie ? 'Mở gian hàng tại đây' : 'Open your shop here'} <ArrowIcon />
            </Link>
          </div>
        </section>
      </div>

      <div style={{ height: 120 }} />
    </div>
  );
}
