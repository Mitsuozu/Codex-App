"use client";

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { 
  Card, 
  CardContent, 
  CardHeader, 
  CardTitle 
} from '@/components/ui/card';
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { 
  Plus, 
  Search, 
  Filter, 
  MoreVertical, 
  FileDown, 
  Eye,
  Trash2,
  Edit2,
  Package,
  Loader2,
  Building,
  Info,
  Upload,
  Camera,
  ImageIcon,
  ArrowRight,
  SortAsc,
  SortDesc,
  Tag,
  ShieldCheck
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger,
  DropdownMenuLabel, 
  DropdownMenuSeparator,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import Image from 'next/image';
import Link from 'next/link';
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { InventoryItem, Transaction } from '@/lib/types';
import { useToast } from "@/hooks/use-toast";
import { useCollection, useFirestore, useMemoFirebase, addDocumentNonBlocking, deleteDocumentNonBlocking, updateDocumentNonBlocking, useUser } from '@/firebase';
import { collection, doc, query, where } from 'firebase/firestore';
import { cn, exportToCSV } from '@/lib/utils';
import { Separator } from '@/components/ui/separator';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { compressImageFile } from '@/lib/image';

const itemSchema = z.object({
  name: z.string().min(2, { message: "Item name must be at least 2 characters." }),
  category: z.string().min(1, { message: "Please select a category." }),
  quantity: z.coerce.number().min(0, { message: "Quantity cannot be negative." }),
  location: z.string().min(2, { message: "Location is required." }),
  statusCondition: z.enum(["New", "Good", "Fair", "Poor", "Damaged"]),
  acquisitionDate: z.string().optional(),
  supplier: z.string().optional(),
  cost: z.coerce.number().optional(),
  warrantyEndDate: z.string().optional(),
  photoUrl: z.string().optional(),
});

type ItemFormValues = z.infer<typeof itemSchema>;

export default function InventoryPage() {
  const firestore = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();
  const [mounted, setMounted] = useState(false);
  
  // Search and Filter State
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [conditionFilter, setConditionFilter] = useState('all');
  const [stockStatusFilter, setStockStatusFilter] = useState('all');
  const [locationFilter, setLocationFilter] = useState('all');
  
  // Sorting State
  const [sortBy, setSortBy] = useState<'name' | 'quantity' | 'acquisitionDate' | 'category'>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [activeItem, setActiveItem] = useState<InventoryItem | null>(null);
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [isUploading, setIsUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const itemsRef = useMemoFirebase(() => {
    if (!user) return null;
    return collection(firestore, 'items');
  }, [firestore, user]);

  const { data: items, isLoading } = useCollection<InventoryItem>(itemsRef);

  const selectedItemTxQuery = useMemoFirebase(() => {
    if (!user || !isSheetOpen || !activeItem) return null;
    return query(collection(firestore, 'transactions'), where('itemId', '==', activeItem.id));
  }, [firestore, user, isSheetOpen, activeItem]);

  const { data: itemTransactions, isLoading: txLoading } = useCollection<Transaction>(selectedItemTxQuery);

  const categories = useMemo(() => {
    if (!items) return [];
    const cats = new Set(items.map(item => item.category));
    return Array.from(cats).sort();
  }, [items]);

  const locations = useMemo(() => {
    if (!items) return [];
    const locs = new Set(items.map(item => item.location));
    return Array.from(locs).sort();
  }, [items]);

  const form = useForm<ItemFormValues>({
    resolver: zodResolver(itemSchema),
    defaultValues: {
      name: "",
      category: "",
      quantity: 1,
      location: "",
      statusCondition: "New",
      acquisitionDate: "",
      supplier: "",
      cost: 0,
      warrantyEndDate: "",
      photoUrl: "",
    },
  });

  useEffect(() => {
    if (dialogMode === 'edit' && activeItem && isDialogOpen) {
      form.reset({
        name: activeItem.name,
        category: activeItem.category,
        quantity: activeItem.quantity,
        location: activeItem.location,
        statusCondition: activeItem.statusCondition,
        acquisitionDate: activeItem.acquisitionDate || "",
        supplier: activeItem.supplier || "",
        cost: activeItem.cost || 0,
        warrantyEndDate: activeItem.warrantyEndDate || "",
        photoUrl: activeItem.photoUrl || "",
      });
    } else if (!isDialogOpen) {
      form.reset({
        name: "",
        category: "",
        quantity: 1,
        location: "",
        statusCondition: "New",
        acquisitionDate: "",
        supplier: "",
        cost: 0,
        warrantyEndDate: "",
        photoUrl: "",
      });
    }
  }, [activeItem, dialogMode, isDialogOpen, form]);

  const filteredItems = useMemo(() => {
    if (!items) return [];
    
    return items
      .filter(item => {
        const matchesSearch = 
          item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          item.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
          item.location.toLowerCase().includes(searchTerm.toLowerCase());
        
        const matchesCategory = categoryFilter === 'all' || item.category === categoryFilter;
        const matchesCondition = conditionFilter === 'all' || item.statusCondition === conditionFilter;
        const matchesLocation = locationFilter === 'all' || item.location === locationFilter;
        
        const matchesStock = stockStatusFilter === 'all' || 
          (stockStatusFilter === 'low' && item.quantity > 0 && item.quantity < 10) ||
          (stockStatusFilter === 'out' && item.quantity === 0) ||
          (stockStatusFilter === 'healthy' && item.quantity >= 10);

        return matchesSearch && matchesCategory && matchesCondition && matchesStock && matchesLocation;
      })
      .sort((a, b) => {
        let comparison = 0;
        if (sortBy === 'name') {
          comparison = a.name.localeCompare(b.name);
        } else if (sortBy === 'quantity') {
          comparison = a.quantity - b.quantity;
        } else if (sortBy === 'acquisitionDate') {
          const dateA = a.acquisitionDate ? new Date(a.acquisitionDate).getTime() : 0;
          const dateB = b.acquisitionDate ? new Date(b.acquisitionDate).getTime() : 0;
          comparison = dateA - dateB;
        } else if (sortBy === 'category') {
          comparison = a.category.localeCompare(b.category);
        }
        return sortOrder === 'asc' ? comparison : -comparison;
      });
  }, [items, searchTerm, categoryFilter, conditionFilter, stockStatusFilter, locationFilter, sortBy, sortOrder]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset so picking the same file again still fires onChange.
    e.target.value = '';
    if (!file) return;

    setPhotoError(null);
    setIsUploading(true);
    try {
      const dataUrl = await compressImageFile(file);
      form.setValue('photoUrl', dataUrl, { shouldValidate: true, shouldDirty: true });
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : 'Could not process the selected image.');
    } finally {
      setIsUploading(false);
    }
  };

  function onSubmit(values: ItemFormValues) {
    if (!itemsRef || !user) return;

    if (dialogMode === 'edit' && activeItem) {
      const docRef = doc(firestore, 'items', activeItem.id);
      updateDocumentNonBlocking(docRef, values);
      toast({
        title: "Update initiated",
        description: `${values.name} changes are being saved.`,
      });
    } else {
      const newItem = {
        ...values,
        last30DayUsage: 0,
      };
      addDocumentNonBlocking(itemsRef, newItem);
      toast({
        title: "Item added",
        description: `${values.name} has been added to the inventory.`,
      });
    }
    
    setIsDialogOpen(false);
  }

  const handleDelete = (id: string) => {
    const docRef = doc(firestore, 'items', id);
    deleteDocumentNonBlocking(docRef);
    toast({
      title: "Deletion initiated",
      description: "The request to remove the item has been sent.",
    });
  };

  const handleOpenEdit = (item: InventoryItem) => {
    setActiveItem(item);
    setDialogMode('edit');
    setPhotoError(null);
    setIsDialogOpen(true);
  };

  const handleOpenAdd = () => {
    setActiveItem(null);
    setDialogMode('add');
    setPhotoError(null);
    setIsDialogOpen(true);
  };

  const handleOpenDetails = (item: InventoryItem) => {
    setActiveItem(item);
    setIsSheetOpen(true);
  };

  const handleExport = () => {
    if (filteredItems.length > 0) {
      exportToCSV(filteredItems, 'codex_inventory');
    }
  };

  const activeFiltersCount = 
    (categoryFilter !== 'all' ? 1 : 0) + 
    (conditionFilter !== 'all' ? 1 : 0) + 
    (stockStatusFilter !== 'all' ? 1 : 0) +
    (locationFilter !== 'all' ? 1 : 0);

  useEffect(() => {
    if (!isDialogOpen && !isSheetOpen) {
      const timer = setTimeout(() => {
        document.body.style.pointerEvents = 'auto';
        document.body.classList.remove('no-scroll');
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [isDialogOpen, isSheetOpen]);

  return (
    <DashboardLayout>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Inventory</h1>
          <p className="text-sm text-muted-foreground">Manage and track organizational physical assets.</p>
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          <Button variant="outline" className="flex-1 sm:flex-none gap-2" onClick={handleExport} disabled={isLoading || filteredItems.length === 0}>
            <FileDown className="h-4 w-4" /> <span className="hidden sm:inline">Export</span>
          </Button>
          
          <Button 
            className="flex-1 sm:flex-none gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={handleOpenAdd}
          >
            <Plus className="h-4 w-4" /> Add Item
          </Button>
        </div>
      </div>

      <Card className="border-none shadow-sm overflow-hidden">
        <CardHeader className="bg-card border-b px-4 md:px-6 py-4">
          <div className="flex flex-col lg:flex-row gap-4 justify-between">
            <div className="relative w-full lg:max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder="Search inventory..." 
                className="pl-9 h-10 border-muted-foreground/20"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-10 gap-2 border-muted-foreground/20 shrink-0">
                    {sortOrder === 'asc' ? <SortAsc className="h-4 w-4" /> : <SortDesc className="h-4 w-4" />}
                    <span className="hidden sm:inline">Sort:</span> {sortBy.charAt(0).toUpperCase() + sortBy.slice(1)}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuLabel>Sort By</DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
                    <DropdownMenuRadioItem value="name">Name</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="quantity">Quantity</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="acquisitionDate">Acquisition Date</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="category">Category</DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>Order</DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={sortOrder} onValueChange={(v) => setSortOrder(v as any)}>
                    <DropdownMenuRadioItem value="asc">Ascending</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="desc">Descending</DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className={cn("h-10 gap-2 border-muted-foreground/20 shrink-0", activeFiltersCount > 0 && "bg-primary/5 border-primary/30")}>
                    <Filter className="h-4 w-4" /> 
                    <span className="hidden sm:inline">Filters</span>
                    {activeFiltersCount > 0 && (
                      <Badge variant="secondary" className="ml-1 h-5 w-5 p-0 flex items-center justify-center rounded-full bg-primary text-primary-foreground">
                        {activeFiltersCount}
                      </Badge>
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64 max-h-[80vh] overflow-y-auto">
                  <DropdownMenuLabel>Stock Status</DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={stockStatusFilter} onValueChange={setStockStatusFilter}>
                    <DropdownMenuRadioItem value="all">All Items</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="low" className="text-orange-600">Low Stock (&lt; 10)</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="out" className="text-red-600">Out of Stock (0)</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="healthy" className="text-green-600">Healthy Stock (&gt;= 10)</DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                  
                  <DropdownMenuSeparator />
                  
                  <DropdownMenuLabel>Category</DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={categoryFilter} onValueChange={setCategoryFilter}>
                    <DropdownMenuRadioItem value="all">All Categories</DropdownMenuRadioItem>
                    {categories.map(cat => (
                      <DropdownMenuRadioItem key={cat} value={cat}>{cat}</DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                  
                  <DropdownMenuSeparator />

                  <DropdownMenuLabel>Location</DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={locationFilter} onValueChange={setLocationFilter}>
                    <DropdownMenuRadioItem value="all">All Locations</DropdownMenuRadioItem>
                    {locations.map(loc => (
                      <DropdownMenuRadioItem key={loc} value={loc}>{loc}</DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>

                  <DropdownMenuSeparator />
                  
                  <DropdownMenuLabel>Condition</DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={conditionFilter} onValueChange={setConditionFilter}>
                    <DropdownMenuRadioItem value="all">All Conditions</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="New">New</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="Good">Good</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="Fair">Fair</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="Poor">Poor</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="Damaged">Damaged</DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                  
                  <DropdownMenuSeparator />
                  
                  <DropdownMenuItem 
                    className="text-center justify-center font-medium text-primary"
                    onClick={() => {
                      setCategoryFilter('all');
                      setConditionFilter('all');
                      setStockStatusFilter('all');
                      setLocationFilter('all');
                    }}
                  >
                    Reset All Filters
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-12 flex flex-col items-center justify-center text-muted-foreground">
              <Loader2 className="h-8 w-8 animate-spin mb-4" />
              <p>Loading inventory...</p>
            </div>
          ) : (
            <>
              <Table>
                <TableHeader className="bg-accent/30">
                  <TableRow>
                    <TableHead className="w-[60px] md:w-[80px]"></TableHead>
                    <TableHead className="font-semibold">Item Details</TableHead>
                    <TableHead className="hidden md:table-cell font-semibold">Category</TableHead>
                    <TableHead className="hidden md:table-cell font-semibold">Acquired</TableHead>
                    <TableHead className="font-semibold text-center">Stock</TableHead>
                    <TableHead className="hidden lg:table-cell font-semibold">Location</TableHead>
                    <TableHead className="hidden sm:table-cell font-semibold">Condition</TableHead>
                    <TableHead className="w-[50px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredItems.map((item) => (
                    <TableRow key={item.id} className="hover:bg-accent/10 transition-colors group">
                      <TableCell>
                        <div className="h-10 w-10 md:h-12 md:w-12 rounded-lg bg-muted flex items-center justify-center overflow-hidden border">
                          {item.photoUrl ? (
                            <div className="relative w-full h-full">
                              <Image 
                                src={item.photoUrl} 
                                alt={item.name} 
                                fill
                                className="object-cover"
                                unoptimized={item.photoUrl.startsWith('data:')}
                              />
                            </div>
                          ) : (
                            <Package className="h-5 w-5 text-muted-foreground" />
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium text-sm md:text-base">{item.name}</span>
                          <span className="text-[10px] md:text-xs text-muted-foreground">ID: {item.id.slice(-6).toUpperCase()}</span>
                          <span className="md:hidden mt-1">
                            <Badge variant="outline" className="text-[10px] h-4 py-0 font-normal border-muted-foreground/30">
                              {item.category}
                            </Badge>
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <Badge variant="outline" className="font-normal border-muted-foreground/30">
                          {item.category}
                        </Badge>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <span className="text-xs">
                          {item.acquisitionDate ? new Date(item.acquisitionDate).toLocaleDateString() : 'N/A'}
                        </span>
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex flex-col items-center justify-center gap-1">
                          <span className={cn(
                            "font-bold text-sm md:text-base",
                            item.quantity === 0 ? "text-red-600" : item.quantity < 10 ? "text-orange-600" : ""
                          )}>
                            {item.quantity}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="hidden lg:table-cell">
                        <span className="text-sm">{item.location}</span>
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <Badge variant="secondary" className={`text-[10px] md:text-xs
                          ${item.statusCondition === 'New' ? 'bg-green-50 text-green-700' : ''}
                          ${item.statusCondition === 'Good' ? 'bg-blue-50 text-blue-700' : ''}
                          ${item.statusCondition === 'Fair' ? 'bg-orange-50 text-orange-700' : ''}
                          ${item.statusCondition === 'Poor' || item.statusCondition === 'Damaged' ? 'bg-red-50 text-red-700' : ''}
                        `}>
                          {item.statusCondition}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem 
                              className="gap-2" 
                              onSelect={(e) => {
                                e.preventDefault(); 
                                setTimeout(() => handleOpenDetails(item), 10);
                              }}
                            >
                              <Eye className="h-4 w-4" /> View Details
                            </DropdownMenuItem>
                            <DropdownMenuItem 
                              className="gap-2" 
                              onSelect={(e) => {
                                e.preventDefault(); 
                                setTimeout(() => handleOpenEdit(item), 10);
                              }}
                            >
                              <Edit2 className="h-4 w-4" /> Edit Item
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem 
                              className="gap-2 text-destructive" 
                              onSelect={(e) => {
                                e.preventDefault();
                                handleDelete(item.id);
                              }}
                            >
                              <Trash2 className="h-4 w-4" /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {filteredItems.length === 0 && (
                <div className="p-12 text-center">
                  <Package className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-20" />
                  <p className="text-muted-foreground font-medium">No items found.</p>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Dialog 
        open={isDialogOpen} 
        onOpenChange={(open) => {
          setIsDialogOpen(open);
          if (!open) {
            setTimeout(() => {
              document.body.style.pointerEvents = 'auto';
            }, 300);
          }
        }}
      >
        <DialogContent className="sm:max-w-[650px] w-[95vw] max-h-[90vh] overflow-y-auto p-4 md:p-6">
          <DialogHeader>
            <DialogTitle>{dialogMode === 'edit' ? 'Edit Item' : 'Add New Inventory Item'}</DialogTitle>
            <DialogDescription>
              {dialogMode === 'edit' ? 'Update the details for this asset.' : 'Enter the details of the new asset below. Leave Date empty if not available.'}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 md:space-y-6 py-2">
              <FormField
                control={form.control}
                name="photoUrl"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Photo</FormLabel>

                    <div className="flex flex-col gap-3">
                      {field.value ? (
                        <div className="relative aspect-video rounded-xl border overflow-hidden bg-accent/20">
                          <Image 
                            src={field.value} 
                            alt="Selected item" 
                            fill 
                            className="object-contain"
                            unoptimized={field.value.startsWith('data:')}
                          />
                          <div className="absolute inset-x-0 bottom-0 flex justify-end gap-2 bg-gradient-to-t from-black/60 to-transparent p-2">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              className="h-8 gap-2"
                              onClick={() => galleryInputRef.current?.click()}
                              disabled={isUploading}
                            >
                              <Upload className="h-3 w-3" /> Replace
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              className="h-8 gap-2"
                              onClick={() => {
                                field.onChange('');
                                setPhotoError(null);
                              }}
                              disabled={isUploading}
                            >
                              <Trash2 className="h-3 w-3" /> Remove
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="aspect-video rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-muted-foreground bg-accent/10">
                          <ImageIcon className="h-10 w-10 mb-2 opacity-20" />
                          <p className="text-xs">No photo selected</p>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          className="h-10 gap-2"
                          onClick={() => cameraInputRef.current?.click()}
                          disabled={isUploading}
                        >
                          {isUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                          Take photo
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          className="h-10 gap-2"
                          onClick={() => galleryInputRef.current?.click()}
                          disabled={isUploading}
                        >
                          <Upload className="h-4 w-4" /> Choose file
                        </Button>
                      </div>

                      <input
                        type="file"
                        ref={cameraInputRef}
                        className="hidden"
                        accept="image/jpeg,image/png,image/webp"
                        capture="environment"
                        onChange={handleFileUpload}
                      />
                      <input
                        type="file"
                        ref={galleryInputRef}
                        className="hidden"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleFileUpload}
                      />

                      {photoError && (
                        <p className="text-[0.8rem] font-medium text-destructive">{photoError}</p>
                      )}
                      <p className="text-[10px] text-muted-foreground">
                        JPG, PNG, or WebP, up to 5 MB. Photos are compressed before saving.
                      </p>

                      <Separator />
                      
                      <div>
                        <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-2">Choose a preset:</p>
                        <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                          {PlaceHolderImages.map((img) => (
                            <div
                              key={img.id}
                              onClick={() => {
                                field.onChange(img.imageUrl);
                                setPhotoError(null);
                              }}
                              className={cn(
                                "relative aspect-square rounded-lg overflow-hidden cursor-pointer border-2 transition-all",
                                field.value === img.imageUrl 
                                  ? "border-primary ring-2 ring-primary/20" 
                                  : "border-transparent"
                              )}
                            >
                              <Image
                                src={img.imageUrl}
                                alt={img.description}
                                fill
                                className="object-cover"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </FormItem>
                )}
              />

              <div className="space-y-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Item Name</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Projector..." {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="category"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Category</FormLabel>
                        <FormControl>
                          <Input placeholder="Electronics" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="quantity"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Quantity</FormLabel>
                        <FormControl>
                          <Input type="number" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="location"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Location</FormLabel>
                        <FormControl>
                          <Input placeholder="Room 402" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="statusCondition"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Condition</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="New">New</SelectItem>
                            <SelectItem value="Good">Good</SelectItem>
                            <SelectItem value="Fair">Fair</SelectItem>
                            <SelectItem value="Poor">Poor</SelectItem>
                            <SelectItem value="Damaged">Damaged</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="acquisitionDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Acquired Date</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} value={field.value || ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="warrantyEndDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Warranty End Date</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} value={field.value || ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="supplier"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Supplier</FormLabel>
                        <FormControl>
                          <Input placeholder="Tech Solutions" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="cost"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Unit Cost (₱)</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.01" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              <DialogFooter className="pt-2">
                <Button type="submit" className="w-full h-11">
                  {dialogMode === 'edit' ? 'Save Changes' : 'Create Asset'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Sheet open={isSheetOpen} onOpenChange={(open) => {
        setIsSheetOpen(open);
        if (!open) {
          setTimeout(() => {
            document.body.style.pointerEvents = 'auto';
          }, 300);
        }
      }}>
        <SheetContent className="w-full sm:max-w-[540px] overflow-y-auto p-4 md:p-6">
          {activeItem && (
            <>
              <SheetHeader className="mb-6">
                <SheetTitle className="text-xl md:text-2xl flex items-center gap-2">
                  <Info className="h-5 w-5 md:h-6 md:w-6 text-primary" />
                  Item Information
                </SheetTitle>
                <SheetDescription>
                  Full profile and activity log
                </SheetDescription>
              </SheetHeader>

              <div className="space-y-6 md:space-y-8">
                <div className="flex flex-col sm:flex-row gap-4 md:gap-6">
                  <div className="w-full sm:w-1/3 aspect-square rounded-xl bg-accent/30 flex items-center justify-center overflow-hidden border">
                    {activeItem.photoUrl ? (
                      <div className="relative w-full h-full">
                        <Image 
                          src={activeItem.photoUrl} 
                          alt={activeItem.name} 
                          fill
                          className="object-cover"
                          unoptimized={activeItem.photoUrl.startsWith('data:')}
                        />
                      </div>
                    ) : (
                      <Package className="h-12 w-12 text-muted-foreground/40" />
                    )}
                  </div>
                  <div className="flex-1 space-y-3">
                    <div>
                      <h3 className="text-lg md:text-xl font-bold">{activeItem.name}</h3>
                      <Badge variant="outline" className="mt-1">{activeItem.category}</Badge>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <p className="text-[10px] text-muted-foreground uppercase font-semibold">Stock</p>
                        <p className={`text-base md:text-lg font-bold ${activeItem.quantity < 10 ? 'text-orange-600' : 'text-green-600'}`}>
                          {activeItem.quantity} units
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-[10px] text-muted-foreground uppercase font-semibold">Condition</p>
                        <Badge variant="secondary" className="text-[10px]">{activeItem.statusCondition}</Badge>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs md:text-sm text-muted-foreground">
                      <Building className="h-4 w-4" />
                      <span>{activeItem.location}</span>
                    </div>
                  </div>
                </div>

                <Separator />

                <div className="grid grid-cols-2 gap-4 md:gap-6">
                  <div className="space-y-3">
                    <h4 className="font-semibold text-sm flex items-center gap-2">
                      <Tag className="h-3 w-3 text-primary" />
                      Procurement
                    </h4>
                    <div className="space-y-2 text-xs">
                      <div className="flex flex-col">
                        <span className="text-muted-foreground">Acquired</span>
                        <span className="font-medium">
                          {mounted && activeItem.acquisitionDate ? new Date(activeItem.acquisitionDate).toLocaleDateString() : 'N/A'}
                        </span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-muted-foreground">Cost</span>
                        <span className="font-medium">{activeItem.cost ? `₱${activeItem.cost.toLocaleString()}` : 'N/A'}</span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-muted-foreground">Supplier</span>
                        <span className="font-medium truncate">{activeItem.supplier || 'Not specified'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-3">
                    <h4 className="font-semibold text-sm flex items-center gap-2">
                      <ShieldCheck className="h-3 w-3 text-primary" />
                      Maintenance
                    </h4>
                    <div className="space-y-2 text-xs">
                      <div className="flex flex-col">
                        <span className="text-muted-foreground">Warranty</span>
                        <span className="font-medium text-orange-600">
                          {mounted && activeItem.warrantyEndDate ? new Date(activeItem.warrantyEndDate).toLocaleDateString() : 'N/A'}
                        </span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-muted-foreground">Usage (30d)</span>
                        <span className="font-medium">{activeItem.last30DayUsage} times</span>
                      </div>
                    </div>
                  </div>
                </div>

                <Separator />

                <div className="space-y-4">
                  <h4 className="font-semibold text-sm flex items-center gap-2 text-muted-foreground uppercase tracking-wider">
                    Recent Activity
                  </h4>
                  
                  {txLoading ? (
                    <div className="flex justify-center py-4">
                      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                    </div>
                  ) : itemTransactions && itemTransactions.length > 0 ? (
                    <div className="space-y-2">
                      {itemTransactions.slice(0, 3).map((tx) => (
                        <div key={tx.id} className="flex items-center justify-between p-2 rounded-lg bg-accent/20 border border-accent/30">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="h-5 text-[9px] px-1">
                              {tx.transactionType}
                            </Badge>
                            <div className="min-w-0">
                              <p className="text-[11px] font-medium truncate">{tx.userName}</p>
                              <p className="text-[9px] text-muted-foreground">
                                {mounted && tx.transactionDate ? new Date(tx.transactionDate).toLocaleDateString() : '...'}
                              </p>
                            </div>
                          </div>
                          <Badge className={`text-[10px] px-1 h-5 ${tx.quantityAffected > 0 ? 'bg-green-50 text-green-700' : 'bg-orange-50 text-orange-700'}`}>
                            {tx.quantityAffected > 0 ? `+${tx.quantityAffected}` : tx.quantityAffected}
                          </Badge>
                        </div>
                      ))}
                      
                      <Button asChild variant="ghost" size="sm" className="w-full h-8 mt-1 text-[11px] font-semibold text-primary">
                        <Link href={`/transactions?itemId=${activeItem.id}`}>
                          View Full Audit Trail <ArrowRight className="h-3 w-3 ml-1" />
                        </Link>
                      </Button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-center text-muted-foreground py-4">No activity logged.</p>
                  )}
                </div>

                <div className="pt-4 flex flex-col sm:flex-row gap-2">
                  <Button className="flex-1 h-10 gap-2" variant="outline" onClick={() => {
                    const item = activeItem;
                    setIsSheetOpen(false);
                    setTimeout(() => handleOpenEdit(item), 400);
                  }}>
                    <Edit2 className="h-4 w-4" /> Edit Profile
                  </Button>
                  <Button className="flex-1 h-10 bg-primary" onClick={() => setIsSheetOpen(false)}>
                    Done
                  </Button>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </DashboardLayout>
  );
}
