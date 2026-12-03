"use client";

import React, { useState, useEffect } from "react";
import { PropertyPhoto } from "@/lib/hostaway/mockData";
import { X, ChevronLeft, ChevronRight, Grid } from "lucide-react";

interface PhotoGalleryModalProps {
  photos: PropertyPhoto[];
  initialIndex?: number;
  isOpen: boolean;
  onClose: () => void;
  propertyName: string;
}

export function PhotoGalleryModal({
  photos,
  initialIndex = 0,
  isOpen,
  onClose,
  propertyName,
}: PhotoGalleryModalProps) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [viewMode, setViewMode] = useState<"slider" | "grid">("slider");

  useEffect(() => {
    setCurrentIndex(initialIndex);
  }, [initialIndex]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") handlePrev();
      if (e.key === "ArrowRight") handleNext();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, photos.length]);

  if (!isOpen) return null;

  const handleNext = () => {
    setCurrentIndex((prev) => (prev + 1) % photos.length);
  };

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev - 1 + photos.length) % photos.length);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col text-white animate-in fade-in duration-200">
      {/* Top Header */}
      <div className="flex items-center justify-between px-4 sm:px-8 py-4 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-4">
          <span className="text-xs uppercase tracking-widest text-brand-gold font-medium">
            Photo {currentIndex + 1} of {photos.length}
          </span>
          <span className="hidden sm:inline text-xs text-brand-stone/60">|</span>
          <span className="hidden sm:inline text-xs text-white/80 font-medium truncate max-w-md">
            {propertyName}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setViewMode(viewMode === "slider" ? "grid" : "slider")}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium min-h-[44px] transition-colors"
          >
            <Grid className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{viewMode === "slider" ? "Grid View" : "Slider"}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-2 min-h-[44px] min-w-[44px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
            aria-label="Close photo viewer"
          >
            <X className="w-5 h-5 text-white" />
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 relative overflow-hidden flex items-center justify-center p-4">
        {viewMode === "slider" ? (
          <div className="w-full h-full flex items-center justify-center relative">
            {/* Prev Button */}
            <button
              type="button"
              onClick={handlePrev}
              className="absolute left-2 sm:left-6 z-10 p-3 min-h-[44px] min-w-[44px] rounded-full bg-black/50 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-sm transition-all"
              aria-label="Previous photo"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            {/* Current Image */}
            <div className="max-w-5xl max-h-[80vh] flex flex-col items-center justify-center">
              <img
                src={photos[currentIndex]?.url}
                alt={`${propertyName} - ${currentIndex + 1}`}
                className="max-h-[75vh] w-auto max-w-full object-contain rounded-lg shadow-2xl select-none"
                onError={(e) => {
                  const target = e.currentTarget;
                  target.onerror = null;
                  target.src =
                    "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1600&q=80";
                }}
              />
              {photos[currentIndex]?.caption && (
                <p className="mt-3 text-xs text-white/80 text-center max-w-xl">
                  {photos[currentIndex].caption}
                </p>
              )}
            </div>

            {/* Next Button */}
            <button
              type="button"
              onClick={handleNext}
              className="absolute right-2 sm:right-6 z-10 p-3 min-h-[44px] min-w-[44px] rounded-full bg-black/50 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-sm transition-all"
              aria-label="Next photo"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>
        ) : (
          /* Grid View Mode */
          <div className="w-full h-full overflow-y-auto max-w-6xl mx-auto py-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {photos.map((photo, idx) => (
                <button
                  key={photo.id || idx}
                  type="button"
                  onClick={() => {
                    setCurrentIndex(idx);
                    setViewMode("slider");
                  }}
                  className={`relative aspect-[4/3] rounded-xl overflow-hidden group focus:outline-none focus:ring-2 focus:ring-brand-gold ${
                    idx === currentIndex ? "ring-2 ring-brand-gold" : ""
                  }`}
                >
                  <img
                    src={photo.url}
                    alt=""
                    className="w-full h-full object-cover transition-transform group-hover:scale-105"
                    onError={(e) => {
                      const target = e.currentTarget;
                      target.onerror = null;
                      target.src =
                        "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1600&q=80";
                    }}
                  />
                  <div className="absolute inset-0 bg-black/20 group-hover:bg-black/0 transition-colors" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Thumbnails strip at bottom (in slider mode) */}
      {viewMode === "slider" && (
        <div className="h-20 shrink-0 border-t border-white/10 px-4 flex items-center gap-2 overflow-x-auto justify-center bg-black/50">
          {photos.map((p, idx) => (
            <button
              key={p.id || idx}
              type="button"
              onClick={() => setCurrentIndex(idx)}
              className={`h-14 aspect-[4/3] rounded-md overflow-hidden shrink-0 border-2 transition-all ${
                idx === currentIndex ? "border-brand-gold scale-105" : "border-transparent opacity-60 hover:opacity-100"
              }`}
            >
              <img src={p.url} alt="" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
