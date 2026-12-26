import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  BookOpen,
  BookMarked,
  PenTool,
  Backpack,
  Briefcase,
  FileText,
  Trophy,
  Sparkles,
  ArrowRight,
  CheckCircle,
  MapPin,
  Phone,
  Clock,
  ArrowUpRight,
  BadgeCheck,
  Send,
  MessageCircle,
} from 'lucide-react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Pagination } from 'swiper/modules';

import 'swiper/css';
import 'swiper/css/pagination';

import { useProducts } from '../api/queries';
import { Product } from '../types';
import QuickViewModal from '../components/QuickViewModal';
import ProductCard from '../components/ProductCard';
import { STORE } from '../components/landing/landingData';
import { MagneticWrapper, SkeletonHandoff } from '../components/ui/MotionPrimitives';
import { toast } from 'sonner';
import { BLOG_POSTS } from '../data/blogData';

const fadeUp = {
  hidden: { opacity: 0, y: 28 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] as const } },
};

const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.1 } },
};

const HomePage: React.FC = () => {
  const { data: products = [], isLoading } = useProducts();

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isQuickViewOpen, setIsQuickViewOpen] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterConsent, setNewsletterConsent] = useState(false);

  const handleNewsletterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterConsent) {
      toast.error('Please tick the email consent checkbox first.');
      return;
    }
    if (newsletterEmail.trim()) {
      toast.success('Subscribed to restock updates. Use code STUDENT10 anytime on NCERT & VGS items.');
      setNewsletterEmail('');
      setNewsletterConsent(false);
    }
  };

  const openQuickView = (product: Product) => {
    setSelectedProduct(product);
    setIsQuickViewOpen(true);
  };

  const bestSellers = products.filter((p) => p.rating >= 4.8);
  const categoryCountMap = products.reduce<Record<string, number>>((acc, p) => {
    acc[p.category] = (acc[p.category] || 0) + 1;
    return acc;
  }, {});
  const categoryTotal = Object.keys(categoryCountMap).length || 8;

  const categoriesList = [
    { name: 'Textbooks', icon: BookOpen, count: `${categoryCountMap['Textbooks'] ?? 0} in catalog`, route: '/books?category=Textbooks', color: '#0A3D91', bg: '#EAF3FF' },
    { name: 'Notebooks & Registers', icon: BookMarked, count: `${categoryCountMap['Notebooks'] ?? 0} in catalog`, route: '/books?category=Notebooks', color: '#6B4C13', bg: '#FFF8E7' },
    { name: 'School Supplies', icon: PenTool, count: `${categoryCountMap['School Supplies'] ?? 0} in catalog`, route: '/books?category=School Supplies', color: '#2D5016', bg: '#F0F7EC' },
    { name: 'Engineering Materials', icon: FileText, count: `${categoryCountMap['Engineering Materials'] ?? 0} in catalog`, route: '/books?category=Engineering Materials', color: '#3B1F7A', bg: '#F3EFFD' },
    { name: 'Question Banks', icon: Sparkles, count: `${categoryCountMap['Question Banks'] ?? 0} in catalog`, route: '/books?category=Question Banks', color: '#174B4B', bg: '#EBF8F8' },
    { name: 'Competitive Exams', icon: Trophy, count: `${categoryCountMap['Competitive Exam Books'] ?? 0} in catalog`, route: '/books?category=Competitive Exam Books', color: '#7A1F1F', bg: '#FDF0F0' },
    { name: 'School Bags', icon: Backpack, count: `${categoryCountMap['School Bags'] ?? 0} in catalog`, route: '/books?category=School Bags', color: '#1A4455', bg: '#EAF4FA' },
    { name: 'College Bags', icon: Briefcase, count: `${categoryCountMap['College Bags'] ?? 0} in catalog`, route: '/books?category=College Bags', color: '#4A1A5A', bg: '#F5EDF9' },
  ];

  const advantages = [
    { title: 'Transparent Pricing', desc: 'Listed prices include GST with zero platform or convenience fees. Store pickup is free.' },
    { title: 'Curriculum-Aligned Stock', desc: 'NCERT, State Board, engineering references, and university semester guides checked in store.' },
    { title: 'VGS & Exam Guides', desc: 'SSC board model papers, TSPSC study manuals, and quantitative aptitude references.' },
    { title: 'Kamareddy Store Pickup', desc: 'Reserve online and collect in person on Station Road with a 4-digit pickup code.' },
    { title: 'Direct Local Support', desc: 'Call or WhatsApp our shop counter directly to verify editions before ordering.' },
    { title: 'Clear 7-Day Returns', desc: 'Easy 7-day replacement or refund for misprinted, damaged, or wrong editions.' },
  ];

  const storeStandards = [
    {
      title: 'Browse & Add to Cart Without Sign-In',
      desc: 'Explore every textbook, notebook, and backpack freely — sign in only when you are ready to proceed to buy.',
      linkTo: '/books',
      linkLabel: 'Browse catalog',
    },
    {
      title: 'Zero Hidden Fees',
      desc: 'Free Store Pickup on Station Road. Home delivery in Kamareddy is ₹40 under ₹500 and free over ₹500.',
      linkTo: '/terms',
      linkLabel: 'Pricing & terms',
    },
    {
      title: 'Privacy & 7-Day Returns',
      desc: 'No ad trackers, full account deletion anytime, and straightforward 7-day replacements for defective editions.',
      linkTo: '/refund-policy',
      linkLabel: 'Refund policy',
    },
  ];

  return (
    <div className="w-full bg-store-accent overflow-x-hidden">

      {/* ═══════════════════════════════════════════════════
          SECTION 1 — SPLIT-SCREEN HERO
      ═══════════════════════════════════════════════════ */}
      <section className="relative bg-white border-b border-slate-200">
        <div className="max-w-screen-xl mx-auto grid grid-cols-1 lg:grid-cols-[1fr_1fr] lg:min-h-[82vh]">

          {/* LEFT — Text Content */}
          <div className="flex flex-col justify-center px-5 sm:px-12 lg:px-16 py-10 sm:py-16 lg:py-24 border-b lg:border-b-0 lg:border-r border-slate-200">

            {/* Store Badge */}
            <div className="inline-flex items-center gap-2 mb-7 w-fit">
              <span className="h-px w-8 bg-[#D4AF37]"></span>
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-store-primary">
                Established · Kamareddy · Station Road
              </span>
            </div>

            <motion.div
              variants={stagger}
              initial="hidden"
              animate="show"
              className="space-y-5"
            >
              <motion.h1
                variants={fadeUp}
                className="text-[2.6rem] sm:text-[3.2rem] font-black leading-[1.1] text-store-primary tracking-tight max-w-lg"
              >
                Sri Thirumala
                <br />
                <span className="text-[#1A1A2E]">General Store</span>
              </motion.h1>

              <motion.p
                variants={fadeUp}
                className="text-slate-700 text-base font-medium leading-relaxed max-w-md"
              >
                Academic textbooks, stationery, question banks, engineering references, and student backpacks in Kamareddy — reserve online for free counter pickup or local delivery.
              </motion.p>

              <motion.div variants={fadeUp} className="flex flex-wrap gap-3 pt-2">
                <MagneticWrapper>
                  <Link
                    to="/books"
                    className="inline-flex items-center gap-2 bg-store-primary hover:bg-store-primary-dark text-white px-6 py-3.5 rounded-lg font-bold text-sm transition-all duration-200 shadow-md hover:shadow-lg"
                  >
                    Browse Catalog
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </MagneticWrapper>
                <Link
                  to="/contact"
                  className="inline-flex items-center gap-2 bg-transparent hover:bg-slate-50 text-slate-800 border border-slate-300 px-6 py-3.5 rounded-lg font-bold text-sm transition-all duration-200"
                >
                  Visit Us In-Store
                </Link>
              </motion.div>

              {/* Micro Info Bar */}
              <motion.div
                variants={fadeUp}
                className="pt-8 mt-2 border-t border-slate-200 grid grid-cols-3 gap-4 text-left"
              >
                <div>
                  <p className="text-xs text-slate-600 font-bold uppercase tracking-wider">Catalog</p>
                  <p className="text-xl font-black text-store-primary mt-0.5">{products.length || 11} Items</p>
                </div>
                <div>
                  <p className="text-xs text-slate-600 font-bold uppercase tracking-wider">Categories</p>
                  <p className="text-xl font-black text-store-primary mt-0.5">{categoryTotal}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-600 font-bold uppercase tracking-wider">Pickup</p>
                  <p className="text-xl font-black text-store-primary mt-0.5">Free Counter</p>
                </div>
              </motion.div>
            </motion.div>
          </div>

          {/* RIGHT — Editorial Image Collage */}
          <div className="relative overflow-hidden bg-[#EAF3FF] flex items-stretch">
            {/* Large background image */}
            <div className="absolute inset-0">
              <img
                src="/images/products/engineering-maths.jpg"
                alt="Engineering mathematics and academic textbooks"
                className="w-full h-full object-cover opacity-20"
              />
              <div className="absolute inset-0 bg-gradient-to-br from-[#EAF3FF]/85 to-[#CFE3FF]/70"></div>
            </div>

            {/* Content overlay - editorial grid */}
            <div className="relative z-10 p-5 sm:p-10 lg:p-12 flex flex-col justify-between w-full">

              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                <div className="bg-white/90 backdrop-blur-sm rounded-xl p-4 border border-white/60 shadow-sm">
                  <span className="text-xs font-bold text-store-primary uppercase tracking-wider block mb-1.5">Exam Prep</span>
                  <p className="text-xs font-bold text-slate-800 leading-snug">TSPSC Group-IV<br />Study Guide</p>
                  <p className="text-xs text-slate-600 mt-1">Vijeta Publications</p>
                </div>
                <div className="bg-store-primary rounded-xl p-4 border border-store-primary-dark shadow-sm">
                  <span className="text-xs font-bold text-white/95 uppercase tracking-wider block mb-1.5">Popular</span>
                  <p className="text-xs font-bold text-white leading-snug">RS Aggarwal<br />Quantitative Aptitude</p>
                  <p className="text-xs text-white/90 mt-1">₹590 · Inclusive of GST</p>
                </div>
              </div>

              <div className="my-5 sm:my-6 rounded-2xl overflow-hidden shadow-xl border-4 border-white/80 relative h-52 sm:h-[260px]">
                <img
                  src="/images/products/ncert-physics-12.jpg"
                  alt="NCERT Physics Class 12 textbook volumes available at Sri Thirumala"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-store-charcoal/85 to-transparent flex items-end p-5">
                  <div>
                    <p className="text-xs text-store-coral font-bold uppercase tracking-wider">{STORE.legalName}</p>
                    <h3 className="text-white font-bold text-base leading-tight mt-1">Station Road, Kamareddy</h3>
                  </div>
                </div>
              </div>

              {/* Bottom: store quick stats */}
              <div className="flex items-center gap-3">
                <div className="bg-white/90 backdrop-blur-sm rounded-xl px-4 py-3 border border-white/50 flex items-center gap-2.5 flex-1">
                  <div className="bg-[#D4AF37]/20 p-1.5 rounded-lg">
                    <Clock className="w-4 h-4 text-store-primary" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs text-slate-600 font-semibold">Pickup</p>
                    <p className="text-sm font-bold text-slate-900">Free In-Store</p>
                  </div>
                </div>
                <div className="bg-white/90 backdrop-blur-sm rounded-xl px-4 py-3 border border-white/50 flex items-center gap-2.5 flex-1">
                  <div className="bg-emerald-100 p-1.5 rounded-lg">
                    <BadgeCheck className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs text-slate-600 font-semibold">Payments</p>
                    <p className="text-sm font-bold text-slate-900">Cash &amp; UPI</p>
                  </div>
                </div>
              </div>

            </div>
          </div>

        </div>
      </section>

      {/* ═══════════════════════════════════════════════════
          SECTION 2 — CATEGORIES (EDITORIAL GRID)
      ═══════════════════════════════════════════════════ */}
      <section className="py-16 px-5 sm:px-8 bg-store-accent border-b border-slate-200/60">
        <div className="max-w-screen-xl mx-auto">
          
          {/* Section Header — Left-aligned, editorial */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-4">
            <div>
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-store-primary block mb-2">Shop By Category</span>
              <h2 className="text-2xl sm:text-3xl font-black text-store-primary leading-tight">Academic & Student Essentials</h2>
            </div>
            <Link to="/books" className="shrink-0 text-xs font-bold text-slate-600 hover:text-store-primary transition flex items-center gap-1.5 border-b border-slate-300 pb-0.5 hover:border-store-primary">
              All products <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Categories Grid — uneven 4-col on large, 2-col on mobile */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {categoriesList.map((cat, idx) => (
              <Link
                to={cat.route}
                key={idx}
                className="group relative flex flex-col bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 hover:shadow-md transition-all duration-250 overflow-hidden"
                style={{ minHeight: idx % 3 === 1 ? '155px' : '135px' }}
              >
                {/* colored accent strip */}
                <div
                  className="absolute top-0 left-0 h-0.5 w-0 group-hover:w-full transition-all duration-400 rounded-t-xl"
                  style={{ backgroundColor: cat.color }}
                ></div>

                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center mb-3 transition-transform duration-300 group-hover:scale-110"
                  style={{ backgroundColor: cat.bg }}
                >
                  <cat.icon className="w-4.5 h-4.5" style={{ color: cat.color }} />
                </div>
                <h3 className="font-bold text-slate-800 group-hover:text-store-primary text-sm leading-snug transition-colors">{cat.name}</h3>
                <p className="text-xs text-slate-600 font-semibold mt-1">{cat.count}</p>
                <div className="flex items-center gap-1 mt-auto pt-3 text-xs font-bold text-slate-600 group-hover:text-store-primary transition-colors">
                  Explore <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════
          SECTION 3 — BESTSELLERS (HORIZONTAL SCROLL CAROUSEL)
      ═══════════════════════════════════════════════════ */}
      <section className="py-16 bg-white border-b border-slate-200/60">
        <div className="max-w-screen-xl mx-auto px-5 sm:px-8">
          <div className="flex items-end justify-between mb-10">
            <div>
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-store-primary block mb-2">Most Popular</span>
              <h2 className="text-2xl sm:text-3xl font-black text-[#1A1A2E] leading-tight">Bestselling Titles</h2>
            </div>
            <Link to="/books" className="shrink-0 text-xs font-bold text-slate-500 hover:text-store-primary transition flex items-center gap-1 border-b border-slate-300 pb-0.5 hover:border-store-primary">
              View All <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <SkeletonHandoff
            isLoading={isLoading}
            skeleton={
              <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="space-y-3" aria-hidden="true">
                    <div className="relative h-64 overflow-hidden rounded-xl bg-slate-100 shimmer-sweep" />
                    <div className="relative h-3 w-1/2 overflow-hidden rounded bg-slate-100 shimmer-sweep" />
                    <div className="relative h-4 w-4/5 overflow-hidden rounded bg-slate-100 shimmer-sweep" />
                  </div>
                ))}
              </div>
            }
          >
            {bestSellers.length > 0 ? (
              <Swiper
                modules={[Autoplay, Pagination]}
                spaceBetween={20}
                slidesPerView={1.2}
                pagination={{ clickable: true }}
                autoplay={{ delay: 4500, disableOnInteraction: false }}
                breakpoints={{
                  480: { slidesPerView: 1.8 },
                  640: { slidesPerView: 2.2 },
                  900: { slidesPerView: 3.2 },
                  1200: { slidesPerView: 4 },
                }}
                className="pb-10"
              >
                {bestSellers.map((product) => (
                  <SwiperSlide key={product._id} className="h-full py-1">
                    <ProductCard product={product} onQuickView={openQuickView} />
                  </SwiperSlide>
                ))}
              </Swiper>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
                {products.slice(0, 4).map((product) => (
                  <ProductCard key={product._id} product={product} onQuickView={openQuickView} />
                ))}
              </div>
            )}
          </SkeletonHandoff>

          {products.length > 0 && (
            <div className="mt-14 border-t border-slate-200/80 pt-12">
              <div className="flex items-end justify-between mb-8">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-[0.2em] text-store-primary block mb-2">Fresh on the Shelves</span>
                  <h2 className="text-xl sm:text-2xl font-black text-[#1A1A2E] leading-tight">Store Catalog</h2>
                </div>
                <Link to="/books" className="shrink-0 text-xs font-bold text-slate-500 hover:text-store-primary transition flex items-center gap-1 border-b border-slate-300 pb-0.5 hover:border-store-primary">
                  Browse All ({products.length}) <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
                {products.slice(0, 8).map((product) => (
                  <ProductCard key={`catalog-${product._id}`} product={product} onQuickView={openQuickView} />
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════
          SECTION 4 — WHY SRI THIRUMALA (EDITORIAL 2-COL)
      ═══════════════════════════════════════════════════ */}
      <section className="py-16 px-5 sm:px-8 bg-store-charcoal">
        <div className="max-w-screen-xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-[400px_1fr] gap-12 items-start">

            {/* Left sticky editorial text block */}
            <div className="space-y-5">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-store-coral block">Why Sri Thirumala?</span>
              <h2 className="text-2xl sm:text-3xl font-black text-white leading-tight">
                Why students across Kamareddy choose us
              </h2>
              <div className="h-0.5 w-12 bg-[#D4AF37] rounded"></div>
              <p className="text-white/75 text-sm leading-relaxed">
                Unlike large e-commerce portals with heavy shipping delays, we hold local inventory of major publishing titles — so you can pick up exactly what you need, the same day.
              </p>

              {/* Store info card */}
              <div className="bg-white/10 border border-white/20 rounded-xl p-5 space-y-4 mt-2">
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-store-coral shrink-0 mt-0.5" />
                  <div>
                    <p className="text-white text-xs font-bold">Station Road, Kamareddy</p>
                    <p className="text-white/65 text-[10px]">Telangana — 503111</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Phone className="w-4 h-4 text-store-coral shrink-0 mt-0.5" />
                  <div>
                    <p className="text-white text-xs font-bold">+91 99498 86640</p>
                    <p className="text-white/65 text-[10px]">WhatsApp orders accepted</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Clock className="w-4 h-4 text-store-coral shrink-0 mt-0.5" />
                  <div>
                    <p className="text-white text-xs font-bold">9:00 AM — 9:00 PM</p>
                    <p className="text-white/65 text-[10px]">Open all days including weekends</p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  to="/contact"
                  className="inline-flex items-center gap-1.5 bg-[#D4AF37] hover:bg-[#C09A25] text-store-charcoal font-black text-xs px-5 py-2.5 rounded-lg transition"
                >
                  Get Directions
                </Link>
                <a
                  href={STORE.whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 bg-[#128C7E] hover:bg-[#075E54] text-white font-black text-xs px-5 py-2.5 rounded-lg transition"
                >
                  WhatsApp Us
                </a>
              </div>
            </div>

            {/* Right — advantage checklist grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {advantages.map((item, idx) => (
                <div
                  key={idx}
                  className="bg-white/8 hover:bg-white/12 border border-white/15 rounded-xl p-5 transition-all duration-200 group"
                >
                  <div className="flex items-center gap-2 mb-2">
                    <CheckCircle className="w-4 h-4 text-store-coral shrink-0" />
                    <h4 className="text-white font-bold text-sm">{item.title}</h4>
                  </div>
                  <p className="text-white/75 text-[11px] leading-relaxed pl-6">{item.desc}</p>
                </div>
              ))}
            </div>

          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════
          SECTION 5 — STORE GALLERY (UNEVEN MASONRY-LIKE)
      ═══════════════════════════════════════════════════ */}
      <section className="py-16 px-5 sm:px-8 bg-store-accent border-b border-slate-200/60">
        <div className="max-w-screen-xl mx-auto">

          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-4">
            <div>
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-store-primary block mb-2">Store Gallery</span>
              <h2 className="text-2xl sm:text-3xl font-black text-store-primary">Inside Sri Thirumala Store</h2>
            </div>
            <p className="text-xs text-slate-500 max-w-xs">
              Walk our shelves stocked with the widest selection of academic and stationery materials in Kamareddy.
            </p>
          </div>

          {/* Uneven 3-column grid with different heights */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">

            {/* Tall image — left */}
            <div className="relative rounded-2xl overflow-hidden group h-56 sm:h-72 lg:h-[380px]">
              <img
                src="/images/products/ncert-maths-10.jpg"
                alt="NCERT Class 10 Mathematics textbook on display"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-600"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent flex items-end p-6">
                <div>
                  <span className="text-xs font-bold text-store-coral uppercase tracking-wider">Textbooks</span>
                  <p className="text-white text-sm font-bold mt-0.5">NCERT &amp; State Board editions</p>
                </div>
              </div>
            </div>

            {/* Middle column — two stacked images */}
            <div className="flex flex-col gap-4">
              <div className="relative rounded-2xl overflow-hidden group flex-1 h-44 sm:h-[175px]">
                <img
                  src="/images/products/maped-geometry-box.jpg"
                  alt="Maped geometry instrument box and stationery"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-600"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/65 to-transparent flex items-end p-4">
                  <p className="text-white text-xs font-bold">School Supplies &amp; Geometry</p>
                </div>
              </div>
              <div className="relative rounded-2xl overflow-hidden group flex-1 h-44 sm:h-[185px]">
                <img
                  src="/images/products/practical-register.jpg"
                  alt="Hardbound student practical laboratory register"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-600"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/65 to-transparent flex items-end p-4">
                  <p className="text-white text-xs font-bold">Notebooks &amp; Registers</p>
                </div>
              </div>
            </div>

            {/* Right — medium + accent info card */}
            <div className="flex flex-col gap-4 sm:col-span-2 lg:col-span-1">
              <div className="relative rounded-2xl overflow-hidden group h-48 sm:h-[240px]">
                <img
                  src="/images/products/skybags-school-backpack.jpg"
                  alt="Skybags student school backpack"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-600"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent flex items-end p-5">
                  <div>
                    <span className="text-xs font-bold text-store-coral uppercase tracking-wider">Bags Collection</span>
                    <p className="text-white text-sm font-bold mt-0.5">School &amp; College Backpacks</p>
                  </div>
                </div>
              </div>
              {/* Info card */}
              <div className="bg-store-charcoal rounded-2xl p-5 flex flex-col justify-between flex-1">
                <div>
                  <span className="text-xs font-bold text-store-coral uppercase tracking-wider">Daily Hours</span>
                  <p className="text-white font-bold text-base mt-1.5">{STORE.hours}</p>
                  <p className="text-white/80 text-xs mt-0.5">{STORE.address}</p>
                </div>
                <Link
                  to="/contact"
                  className="mt-4 inline-flex items-center gap-1.5 text-white/80 hover:text-white text-[10px] font-black uppercase tracking-widest transition"
                >
                  Get Directions <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════
          SECTION 6 — QUICK LINKS (EDITORIAL RESOURCES)
      ═══════════════════════════════════════════════════ */}
      <section className="py-14 px-5 sm:px-8 bg-white border-b border-slate-200/60">
        <div className="max-w-screen-xl mx-auto">
          <div className="mb-8">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-store-primary block mb-2">Academic Catalog</span>
            <h2 className="text-xl sm:text-2xl font-black text-[#1A1A2E]">Popular Sections Right Now</h2>
          </div>

          {/* 4-col editorial cards — unequal visual weight */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="border border-slate-200 rounded-xl p-5 hover:border-store-primary/30 hover:bg-store-peach-light transition-all group">
              <span className="inline-block text-[9px] font-black bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded uppercase tracking-wider mb-3">🟢 Catalog Update</span>
              <h3 className="font-bold text-slate-800 text-sm leading-snug group-hover:text-store-primary transition">Latest Arrivals</h3>
              <p className="text-[10px] text-slate-500 mt-1.5 leading-relaxed">New registers, CBSE textbooks, and competitive workbooks cataloged weekly.</p>
              <Link to="/books?sort=newest" className="mt-4 flex items-center gap-1 text-[10px] font-bold text-store-primary hover:gap-2 transition-all">
                Explore <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            <div className="border border-slate-200 rounded-xl p-5 hover:border-store-primary/30 hover:bg-store-peach-light transition-all group">
              <span className="inline-block text-[9px] font-black bg-rose-50 text-rose-700 px-2 py-0.5 rounded uppercase tracking-wider mb-3">🔴 Exam Season</span>
              <h3 className="font-bold text-slate-800 text-sm leading-snug group-hover:text-store-primary transition">Exam Prep Picks</h3>
              <p className="text-[10px] text-slate-500 mt-1.5 leading-relaxed">TSPSC, board guides, and model question banks to secure high marks.</p>
              <Link to="/books?category=Question Banks" className="mt-4 flex items-center gap-1 text-[10px] font-bold text-store-primary hover:gap-2 transition-all">
                View Exam Prep <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            <div className="border border-slate-200 rounded-xl p-5 hover:border-store-primary/30 hover:bg-store-peach-light transition-all group">
              <span className="inline-block text-[9px] font-black bg-blue-50 text-blue-700 px-2 py-0.5 rounded uppercase tracking-wider mb-3">🔵 Engineering & Degree</span>
              <h3 className="font-bold text-slate-800 text-sm leading-snug group-hover:text-store-primary transition">Semester Guides</h3>
              <p className="text-[10px] text-slate-500 mt-1.5 leading-relaxed">B.Tech university math guides, chemistry tables, and degree standard references.</p>
              <Link to="/books?category=Engineering Materials" className="mt-4 flex items-center gap-1 text-[10px] font-bold text-store-primary hover:gap-2 transition-all">
                Browse Semesters <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            <div className="border border-slate-200 rounded-xl p-5 hover:border-store-primary/30 hover:bg-store-peach-light transition-all group">
              <span className="inline-block text-[9px] font-black bg-amber-50 text-amber-700 px-2 py-0.5 rounded uppercase tracking-wider mb-3">⭐ Trending</span>
              <h3 className="font-bold text-slate-800 text-sm leading-snug group-hover:text-store-primary transition">Trending Materials</h3>
              <p className="text-[10px] text-slate-500 mt-1.5 leading-relaxed">RS Aggarwal quant books, Classmate drawing journals, premium double-strap backpacks.</p>
              <Link to="/books" className="mt-4 flex items-center gap-1 text-[10px] font-bold text-store-primary hover:gap-2 transition-all">
                Shop Now <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════
          SECTION 7 — STORE STANDARDS & POLICIES
      ═══════════════════════════════════════════════════ */}
      <section className="py-16 px-5 sm:px-8 bg-store-accent border-b border-slate-200/60">
        <div className="max-w-screen-xl mx-auto">

          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-store-primary block mb-2">Customer Commitments</span>
              <h2 className="text-2xl sm:text-3xl font-black text-store-charcoal font-serif">Clear Policies, Honest Pricing</h2>
            </div>
            <Link to="/privacy" className="text-xs font-bold text-store-primary underline-offset-4 hover:underline shrink-0">
              Read all policies
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {storeStandards.map((item) => (
              <div key={item.title} className="bg-white border border-slate-200 rounded-xl p-6 text-left flex flex-col justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{item.title}</h3>
                  <p className="text-slate-700 text-sm leading-relaxed mt-2">{item.desc}</p>
                </div>
                <Link
                  to={item.linkTo}
                  className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-store-primary hover:underline underline-offset-4"
                >
                  {item.linkLabel} <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            ))}
          </div>

        </div>
      </section>

      {/* ═══════════════════════════════════════════════════
          SECTION 8 — CONTENT MARKETING (STUDY GUIDES & BLOG)
      ═══════════════════════════════════════════════════ */}
      <section className="py-16 px-5 sm:px-8 bg-white border-b border-slate-200/60">
        <div className="max-w-screen-xl mx-auto">
          
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-4">
            <div>
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-store-primary block mb-2">From The Study Desk</span>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 font-serif">Academic Guides &amp; Exam Roadmaps</h2>
              <p className="text-slate-500 text-xs sm:text-sm mt-1 max-w-lg font-medium">
                Expert textbook analysis, syllabus overviews, and student stationery recommendations curated by Kamareddy's veteran booksellers.
              </p>
            </div>
            <Link
              to="/blog"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-store-primary hover:text-store-primary-dark transition shrink-0"
            >
              Browse All Journal Articles <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {BLOG_POSTS.slice(0, 3).map((post) => (
              <article
                key={post.id}
                className="bg-slate-50 rounded-2xl border border-slate-200/80 overflow-hidden flex flex-col justify-between hover:shadow-lg transition-all duration-300 group"
              >
                <div>
                  <div className="h-48 overflow-hidden relative">
                    <img
                      src={post.coverImage}
                      alt={post.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <span className="absolute top-3 left-3 bg-white/95 px-3 py-1 rounded-full text-[10px] font-black text-store-primary shadow-xs">
                      {post.category}
                    </span>
                  </div>

                  <div className="p-6 space-y-2.5">
                    <div className="text-xs text-slate-600 font-bold flex items-center gap-2">
                      <span>{post.publishedAt}</span>
                      <span>•</span>
                      <span>{post.readTime}</span>
                    </div>

                    <h3 className="text-base font-bold text-slate-900 group-hover:text-store-primary transition leading-snug">
                      <Link to={`/blog/${post.slug}`}>
                        {post.title}
                      </Link>
                    </h3>

                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {post.excerpt}
                    </p>
                  </div>
                </div>

                <div className="p-6 pt-0">
                  <Link
                    to={`/blog/${post.slug}`}
                    className="inline-flex items-center text-xs font-bold text-store-primary group-hover:translate-x-1 transition-transform"
                  >
                    Read Guide <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Link>
                </div>
              </article>
            ))}
          </div>

        </div>
      </section>

      {/* ═══════════════════════════════════════════════════
          SECTION 9 — CATALOG HIGHLIGHTS & DIRECT CHANNELS
      ═══════════════════════════════════════════════════ */}
      <section className="py-16 px-5 sm:px-8 bg-store-accent border-b border-slate-200/60">
        <div className="max-w-screen-xl mx-auto">

          <div className="text-center max-w-2xl mx-auto mb-10 space-y-2">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-store-primary block">In-Store Highlights</span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 font-serif">Featured Supplies &amp; Direct Support</h2>
            <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
              Stocked locally at {STORE.address}. Message our store counter directly on WhatsApp to confirm editions or quantities.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
            <Link to="/book/nb-1" className="relative rounded-2xl overflow-hidden group aspect-square bg-slate-200">
              <img
                src="/images/products/classmate-notebooks.jpg"
                alt="Classmate single-line 200-page notebooks pack of 6"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            </Link>
            <Link to="/book/tb-1" className="relative rounded-2xl overflow-hidden group aspect-square bg-slate-200">
              <img
                src="/images/products/ncert-physics-12.jpg"
                alt="NCERT Physics Class 12 Part 1 and 2 textbooks"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            </Link>
            <Link to="/book/qb-1" className="relative rounded-2xl overflow-hidden group aspect-square bg-slate-200">
              <img
                src="/images/products/vgs-ssc-science.jpg"
                alt="VGS SSC Class 10 Science question bank"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            </Link>
            <Link to="/book/bag-2" className="relative rounded-2xl overflow-hidden group aspect-square bg-slate-200">
              <img
                src="/images/products/wildcraft-college-backpack.jpg"
                alt="Wildcraft Unisex Laptop College Backpack"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            </Link>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              to="/contact"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-store-charcoal text-white text-xs font-bold rounded-xl shadow-xs hover:bg-slate-800 transition"
            >
              Visit Station Road Store
            </Link>
            <a
              href={STORE.whatsappHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#128C7E] hover:bg-[#075E54] text-white text-xs font-bold rounded-xl shadow-xs transition"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" /> Ask Stock on WhatsApp
            </a>
          </div>

        </div>
      </section>

      {/* ═══════════════════════════════════════════════════
          SECTION 10 — STUDENT COUPON & OPTIONAL UPDATES
      ═══════════════════════════════════════════════════ */}
      <section className="py-14 px-5 sm:px-8 bg-white border-b border-slate-200/60">
        <div className="max-w-screen-xl mx-auto">
          <div className="bg-gradient-to-br from-store-charcoal to-slate-900 rounded-3xl p-6 sm:p-14 text-white relative overflow-hidden shadow-xl">
            <div className="relative z-10 max-w-2xl space-y-4">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white/10 text-store-coral border border-white/15">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" /> Code: STUDENT10 (10% Off)
              </span>
              <h2 className="text-2xl sm:text-4xl font-black font-serif leading-tight">
                Use Code STUDENT10 Anytime at Checkout
              </h2>
              <p className="text-slate-200 text-xs sm:text-sm font-medium leading-relaxed">
                No email signup is required to use STUDENT10. Optionally subscribe below if you want restock notifications for new semester guides (unsubscribe anytime).
              </p>

              <form onSubmit={handleNewsletterSubmit} className="pt-2 space-y-3 max-w-md">
                <div className="flex flex-col sm:flex-row gap-3">
                  <label htmlFor="homepage-updates-email" className="sr-only">Email address for restock updates</label>
                  <input
                    id="homepage-updates-email"
                    type="email"
                    required
                    placeholder="Enter your email (optional)..."
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    className="px-4 py-3 bg-white/10 border border-white/25 rounded-xl text-sm text-white placeholder:text-slate-300 focus:outline-none focus:bg-white/20 focus:border-store-coral flex-1"
                  />
                  <button
                    type="submit"
                    className="px-6 py-3 bg-store-primary hover:bg-store-primary-dark text-white text-xs font-bold rounded-xl shadow-md transition flex items-center justify-center gap-2 shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" /> Subscribe
                  </button>
                </div>
                <label className="flex cursor-pointer items-start gap-2 text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={newsletterConsent}
                    onChange={(e) => setNewsletterConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-store-coral"
                  />
                  <span>
                    I consent to receive occasional restock emails under the{' '}
                    <Link to="/privacy" className="underline underline-offset-2 text-white">Privacy Policy</Link> (unsubscribe anytime).
                  </span>
                </label>
              </form>
            </div>

          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════
          SECTION 11 — BOTTOM CTA (EDITORIAL ASSISTANCE STRIP)
      ═══════════════════════════════════════════════════ */}
      <section className="py-14 px-5 sm:px-8 bg-white">
        <div className="max-w-screen-xl mx-auto">
          <div className="border border-slate-200 rounded-3xl bg-[#F8FAFF] px-8 sm:px-12 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div>
              <span className="text-[10px] font-black text-store-primary uppercase tracking-widest block mb-1">Direct Bookstore Assistance</span>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 font-serif">Need help selecting your syllabus guide?</h3>
              <p className="text-slate-600 text-xs sm:text-sm mt-1 max-w-md font-medium">
                Call or WhatsApp our bookstore staff with your class, board, and subject — and we will confirm stock availability instantly.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <a
                href="https://wa.me/919949886640?text=Hi%20Sri%20Thirumala%20Store%2C%20I%20need%20help%20choosing%20books"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 bg-[#128C7E] hover:bg-[#075E54] text-white font-bold text-xs sm:text-sm px-6 py-3.5 rounded-xl transition shadow-xs"
              >
                <MessageCircle className="w-4 h-4" /> WhatsApp Us
              </a>
              <a
                href="tel:9949886640"
                className="inline-flex items-center gap-2 bg-store-primary hover:bg-store-primary-dark text-white font-bold text-xs sm:text-sm px-6 py-3.5 rounded-xl transition shadow-xs min-h-[48px]"
              >
                <Phone className="w-4 h-4" /> Call +91 99498 86640
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Quick View Modal */}
      <QuickViewModal
        product={selectedProduct}
        isOpen={isQuickViewOpen}
        onClose={() => setIsQuickViewOpen(false)}
      />

    </div>
  );
};

export default HomePage;
